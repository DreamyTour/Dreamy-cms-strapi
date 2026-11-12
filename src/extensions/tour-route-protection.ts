import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { routeContent } from '../shared/tour-route-contract';

export const TOUR_UID = 'api::tour.tour';
export const routeRevision = (plan: unknown) => createHash('sha256').update(routeContent(plan)).digest('hex');
// Resolve the exact utils copy used by Strapi, so its instanceof error handling works
// with pnpm's isolated dependency tree without installing a second version.
const { errors } = createRequire(require.resolve('@strapi/strapi/package.json'))('@strapi/utils');
export class RouteProtectionError extends errors.ApplicationError {
  constructor(code: string, message: string) { super(message, { code }); }
}
const fail = (code: string, message: string): never => { throw new RouteProtectionError(code, message); };
const days = (record: any): any[] => record?.tab?.maps?.mapstops ?? [];
function geometryRecords(plan: any) {
  return [...(plan?.legs ?? []), ...(plan?.archivedLegs ?? [])].filter(leg => leg?.geometry != null)
    .map(leg => ({ key: routeContent({ id: leg.id, geometry: leg.geometry }), fileName: leg.geometryMeta?.fileName }));
}
function validGeometry(value: any): boolean {
  if (value?.type === 'Feature') return validGeometry(value.geometry);
  if (value?.type === 'LineString') return validGeometry(value.coordinates);
  return Array.isArray(value) && value.length >= 2 && value.length <= 20000 && value.every(point =>
    Array.isArray(point) && point.length >= 2 && typeof point[0] === 'number' && typeof point[1] === 'number' &&
    Number.isFinite(point[0]) && Number.isFinite(point[1]) && Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 90);
}
export function validateRoutePlan(plan: any) {
  if (plan == null) return;
  if (plan.version !== 1 || !Array.isArray(plan.legs) || plan.legs.length > 50 ||
      (plan.archivedLegs != null && !Array.isArray(plan.archivedLegs))) fail('invalid_route', 'El recorrido no es válido. No se modificó el original.');
  for (const leg of [...plan.legs, ...(plan.archivedLegs ?? [])]) {
    if (!leg || typeof leg.id !== 'string' || !leg.id || !['walking', 'bus', 'train', 'boat', 'flight'].includes(leg.mode) ||
        !leg.destination || typeof leg.destination.label !== 'string' || !validGeometry([leg.destination.coordinates, leg.destination.coordinates]) ||
        (leg.geometry != null && !validGeometry(leg.geometry))) fail('invalid_route', 'Hay un tramo inválido. No se descartó su geometría.');
  }
  if (new Set(plan.legs.map((leg: any) => leg.id)).size !== plan.legs.length) fail('invalid_route', 'Hay identificadores de tramo duplicados.');
  if (plan.start != null && (typeof plan.start.label !== 'string' || !validGeometry([plan.start.coordinates, plan.start.coordinates]))) fail('invalid_route', 'La salida no es válida.');
}
function matchingDay(old: any, incoming: any[]) {
  const byIdentity = incoming.find(day => old.routePlan?.dayId && day.routePlan?.dayId === old.routePlan.dayId) ??
    incoming.find(day => day.id != null && day.id === old.id);
  if (byIdentity) return byIdentity;
  // Published and draft component IDs differ in Strapi. Only a unique day number is a legacy fallback.
  const byOrder = incoming.filter(day => day.order === old.order);
  return byOrder.length === 1 ? byOrder[0] : undefined;
}
export function assertGeometriesPreserved(before: any[], after: any[]) {
  for (const old of before) {
    const records = geometryRecords(old.routePlan);
    if (!records.length) continue;
    const next = matchingDay(old, after);
    const remaining = geometryRecords(next?.routePlan);
    for (const record of records) {
      const index = remaining.findIndex(candidate => candidate.key === record.key && (!record.fileName || candidate.fileName === record.fileName));
      if (index < 0) fail('geometry_loss', 'El guardado eliminaría un trazado existente. Conserva el anterior en el archivo del día antes de reemplazarlo o eliminar una visita.');
      remaining.splice(index, 1);
    }
  }
}
/** Pure policy, also exercised by isolated SQLite tests. Mutates only incoming request data. */
export function protectRouteUpdate(before: any[], incoming: any[]) {
  for (const old of before) {
    const next = matchingDay(old, incoming);
    if (!next && old.routePlan != null) fail('day_loss', 'No se puede eliminar un día con recorrido guardado. Conserva primero sus datos.');
    const plan = next?.routePlan ?? null;
    if (routeContent(old.routePlan) !== routeContent(plan)) {
      if (plan?._baseRevision !== routeRevision(old.routePlan)) fail('stale_route', 'Otra versión del recorrido fue guardada o falta su revisión. Descarga tus cambios y vuelve a abrir el tour.');
      validateRoutePlan(plan);
    }
  }
  assertGeometriesPreserved(before, incoming);
  for (const day of incoming) {
    if (!matchingDay(day, before)) validateRoutePlan(day.routePlan);
    if (day.routePlan && typeof day.routePlan === 'object') delete day.routePlan._baseRevision;
  }
}

export function registerTourRouteProtection(strapi: any) {
  strapi.documents.use(async (context: any, next: () => Promise<any>) => {
    if (context.uid !== TOUR_UID || !['create', 'update', 'publish', 'discardDraft', 'delete'].includes(context.action)) return next();
    const { params, action } = context;
    if (action === 'create') {
      for (const day of days(params.data)) { validateRoutePlan(day.routePlan); if (day.routePlan) delete day.routePlan._baseRevision; }
      return next();
    }
    if (!params.documentId) return next();
    // Row locks serialize the comparison AND document-service write across processes.
    // SQLite rejects a competing deferred writer rather than permitting a lost update.
    return strapi.db.transaction(async ({ trx }: any) => {
      const table = strapi.db.metadata.get(TOUR_UID).tableName;
      await trx(table).where('document_id', params.documentId).orderBy('id').forUpdate().select('id');
      const locale = params.locale ?? await strapi.plugin('i18n').service('locales').getDefaultLocale();
      if (locale === '*') fail('ambiguous_locale', 'Actualiza cada idioma del recorrido por separado.');
      const populate = { tab: { populate: { maps: { populate: { mapstops: true } } } } };
      const draft = await strapi.documents(TOUR_UID).findOne({ documentId: params.documentId, locale, status: 'draft', populate });
      const published = await strapi.documents(TOUR_UID).findOne({ documentId: params.documentId, locale, status: 'published', populate });
      if (action === 'update' && Object.prototype.hasOwnProperty.call(params.data ?? {}, 'tab')) {
        const tab = params.data.tab;
        const changedMaps = tab == null || Object.prototype.hasOwnProperty.call(tab, 'maps');
        const maps = tab?.maps;
        if (!changedMaps && tab?.id !== draft?.tab?.id && days(draft).some(day => day.routePlan != null)) fail('partial_route_loss', 'No se puede reemplazar el bloque del tour omitiendo sus recorridos.');
        if (changedMaps) {
          const explicitDays = maps == null || Object.prototype.hasOwnProperty.call(maps, 'mapstops');
          if (explicitDays) protectRouteUpdate(days(draft), days(params.data));
          else if (maps?.id !== draft?.tab?.maps?.id && days(draft).some(day => day.routePlan != null)) fail('partial_route_loss', 'No se puede reemplazar el mapa omitiendo sus días.');
        }
      }
      if (action === 'publish') assertGeometriesPreserved(days(published), days(draft));
      if (action === 'discardDraft') assertGeometriesPreserved(days(draft), days(published));
      if (action === 'delete' && [...days(draft), ...days(published)].some(day => geometryRecords(day.routePlan).length)) fail('protected_tour', 'Este tour contiene trazados protegidos; no se eliminarán con el documento.');
      return next();
    });
  });
}
