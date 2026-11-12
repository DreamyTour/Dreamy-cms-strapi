import React, { forwardRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth, useForm } from '@strapi/strapi/admin';
import { ROUTE_PROTOCOL, routeContent, sameRouteIdentity } from '../shared/tour-route-contract';

interface Props { name: string; value: any; disabled?: boolean; error?: string; onChange: (event: { target: { name: string; type: string; value: unknown } }) => void }
const get = (object: any, path: string): any => path.split('.').reduce((current, key) => current?.[key], object);
function lastPlace(stop: any) {
  const last = stop?.routePlan?.legs?.at(-1)?.destination ?? stop?.routePlan?.start;
  if (last?.coordinates?.length === 2) return last;
  if (stop?.latitude == null || stop?.longitude == null) return null;
  const coordinates = [Number(stop.longitude), Number(stop.latitude)];
  return coordinates.every(Number.isFinite) ? { label: stop.title || 'Destino anterior', coordinates } : null;
}
async function fingerprint(value: unknown) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(routeContent(value)));
  return Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('');
}
const Input = forwardRef<HTMLIFrameElement, Props>(function Input({ name, value, disabled, error, onChange }, ref) {
  const frame = useRef<HTMLIFrameElement | null>(null);
  const [ready, setReady] = useState(false);
  const values: any = useForm('TourRouteInput', state => state.values);
  const initialValues: any = useForm('TourRouteInput', state => state.initialValues);
  const isSubmitting = useForm('TourRouteInput', state => state.isSubmitting);
  const token = useAuth('TourRouteInput', state => state.token);
  const match = name.match(/^(.*)\.(\d+)\.routePlan$/);
  const stops = match ? get(values, match[1]) : null;
  const current = match ? stops?.[Number(match[2])] : null;
  const preceding = Array.isArray(stops) ? stops.filter((stop: any) => Number(stop.order) < Number(current?.order)).sort((a: any, b: any) => Number(a.order) - Number(b.order)).at(-1) : null;
  const params = new URLSearchParams(window.location.search);
  const documentId = values?.documentId || decodeURIComponent(window.location.pathname.split('/').filter(Boolean).at(-1) || 'create');
  const locale = values?.locale || params.get('plugins[i18n][locale]') || params.get('locale') || 'es';
  const dayKey = String(current?.id ?? current?.__temp_key__ ?? name);
  const scope = `${documentId}:${locale}:${dayKey}`;
  const identity = useMemo(() => ({ documentId, locale, dayKey, sessionId: crypto.randomUUID() }), [scope]);
  const frontend = process.env.STRAPI_ADMIN_TOUR_MAP_FRONTEND_URL || (import.meta.env.DEV ? 'http://localhost:4321' : '');
  let origin = ''; try { origin = new URL(frontend).origin; } catch { /* configuration error */ }
  const [access, setAccess] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [verification, setVerification] = useState<'checking' | 'pending' | 'saved' | 'error'>('checking');
  const [verificationAttempt, setVerificationAttempt] = useState(0);
  const base = useRef<{ scope: string; hash: string } | null>(null);
  const verified = useRef<string | null>(null);
  const acceptedSequence = useRef(0);
  const outboundSequence = useRef(0);
  const latest = useRef<any>(null);
  latest.current = { identity, value, onChange, name, disabled: Boolean(disabled) || isSubmitting, current, initial: get(initialValues, name) };
  useEffect(() => {
    base.current = null; verified.current = null; acceptedSequence.current = 0; outboundSequence.current = 0;
    setVerification('checking'); setReady(false);
  }, [scope]);
  useEffect(() => {
    if (!origin || !token) { setAccess('error'); return; }
    const controller = new AbortController();
    const authorize = async () => {
      try {
        const response = await fetch(`${origin}/api/cms/session`, { method: 'POST', credentials: 'include', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, signal: controller.signal });
        if (!response.ok) throw Error('unauthorized');
        if (!controller.signal.aborted) setAccess('ready');
      } catch { if (!controller.signal.aborted) setAccess('error'); }
    };
    void authorize();
    const timer = window.setInterval(() => void authorize(), 120000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [origin, token, attempt]);
  // Persistence is established by a new authenticated GET, never by a clean form.
  useEffect(() => {
    if (!token || isSubmitting) return;
    const controller = new AbortController();
    const selectedIdentity = identity;
    setVerification('checking');
    const verify = async () => {
      try {
        let saved: any = null;
        if (documentId !== 'create') {
          const url = new URL(`/content-manager/collection-types/api::tour.tour/${encodeURIComponent(documentId)}`, window.location.origin);
          url.searchParams.set('locale', locale); url.searchParams.set('status', 'draft');
          const response = await fetch(url, { cache: 'no-store', headers: { Authorization: `Bearer ${token}` }, signal: controller.signal });
          if (!response.ok) throw Error('read failed');
          const body = await response.json();
          const days = (body.data ?? body).tab?.maps?.mapstops ?? [];
          const day = days.find((item: any) => String(item.id) === dayKey || (value?.dayId && item.routePlan?.dayId === value.dayId));
          if (!day && current?.id != null) throw Error('day identity mismatch');
          saved = day?.routePlan ?? null;
        }
        const signature = routeContent(saved);
        const hash = await fingerprint(saved);
        if (controller.signal.aborted || !sameRouteIdentity(latest.current.identity, selectedIdentity)) return;
        const live = routeContent(latest.current.value);
        if (signature !== live && signature !== routeContent(latest.current.initial)) throw Error('server conflict');
        base.current = { scope, hash }; verified.current = signature;
        setVerification(documentId !== 'create' && signature === live ? 'saved' : 'pending');
      } catch { if (!controller.signal.aborted) setVerification('error'); }
    };
    void verify();
    return () => controller.abort();
  }, [scope, token, isSubmitting, routeContent(get(initialValues, name)), verificationAttempt]);
  const send = useCallback(() => {
    const state = latest.current;
    frame.current?.contentWindow?.postMessage({ type: 'dreamy-route-init', protocol: ROUTE_PROTOCOL, identity: state.identity,
      sequence: ++outboundSequence.current, ackSequence: acceptedSequence.current, value: state.value,
      inheritedStart: lastPlace(preceding), legacyDestination: lastPlace(state.current), legacyMode: state.current?.transportMode,
      disabled: Boolean(state.disabled) || !base.current || verification === 'error',
      persisted: verified.current === routeContent(state.value) && verification === 'saved',
    }, origin);
  }, [origin, verification, routeContent(lastPlace(preceding))]);
  useEffect(() => { if (ready && origin) send(); }, [ready, origin, send, routeContent(value), disabled, isSubmitting, scope]);
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin === 'null' || event.origin !== origin || event.source !== frame.current?.contentWindow || event.data?.protocol !== ROUTE_PROTOCOL) return;
      if (event.data.type === 'dreamy-route-ready') { setReady(true); send(); }
      const state = latest.current;
      if (event.data.type !== 'dreamy-route-change' || state.disabled || !base.current || base.current.scope !== scope || !sameRouteIdentity(event.data.identity, state.identity)) return;
      if (!Number.isSafeInteger(event.data.sequence) || event.data.sequence <= acceptedSequence.current) return;
      const plan = event.data.value;
      if (plan?.version !== 1 || !Array.isArray(plan.legs) || plan.legs.length > 50) return;
      acceptedSequence.current = event.data.sequence;
      setVerification('pending');
      state.onChange({ target: { name: state.name, type: 'json', value: { ...plan, _baseRevision: base.current.hash } } });
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [origin, scope, send]);
  if (!origin) return <p>Configura STRAPI_ADMIN_TOUR_MAP_FRONTEND_URL y reconstruye el panel.</p>;
  if (access !== 'ready') return <div role="status"><p>{access === 'loading' ? 'Abriendo editor…' : 'No se pudo autorizar el editor.'}</p>{access === 'error' && <button type="button" onClick={() => { setAccess('loading'); setAttempt(n => n + 1); }}>Reintentar</button>}</div>;
  return <div style={{ width: '100%' }}>
    <p style={{ marginBottom: 12, fontWeight: 600 }}>Recorrido del día</p>
    <p role="status">{verification === 'saved' ? 'Guardado · verificado en el servidor' : verification === 'checking' ? 'Verificando versión guardada…' : verification === 'error' ? 'No se pudo verificar el guardado o existe otra versión. Tus datos no se reemplazaron.' : 'Pendiente de guardar'}</p>
    <button type="button" disabled={Boolean(isSubmitting)} onClick={() => setVerificationAttempt(n => n + 1)}>Verificar guardado</button>
    <iframe key={scope} ref={element => { frame.current = element; if (typeof ref === 'function') ref(element); else if (ref) ref.current = element; }} src={`${origin}/cms/map-editor`} title="Editar destinos y transportes de este día" style={{ width: '100%', height: 900, border: '1px solid #a5b4a9', borderRadius: 12, background: '#fff' }} onLoad={() => { setReady(false); send(); }} />
    <p style={{ marginTop: 8, fontSize: 12 }}>Guarda con el botón del tour. «Guardado» se muestra únicamente después de volver a leer el servidor. Los trazados anteriores se conservan.</p>
    {error && <p role="alert">{error}</p>}
  </div>;
});
export default Input;
