/** Place optional tour highlights directly after the introduction in the CMS. */
export async function configureTourWhyChooseField(strapi: any) {
  const service = strapi.plugin('content-manager').service('content-types');
  const contentType = service.findContentType('api::tour.tour');
  if (!contentType?.attributes.whyChooseTour) return;
  const configuration = await service.findConfiguration(contentType);
  const rows = configuration.layouts.edit
    .map((row: any[]) => row.filter((field) => field.name !== 'whyChooseTour'))
    .filter((row: any[]) => row.length);
  const contentIndex = rows.findIndex((row: any[]) => row.some((field) => field.name === 'content'));
  rows.splice(contentIndex >= 0 ? contentIndex + 1 : rows.length, 0, [{ name: 'whyChooseTour', size: 12 }]);
  const metadata = configuration.metadatas.whyChooseTour;
  await service.updateConfiguration(contentType, {
    ...configuration,
    layouts: { ...configuration.layouts, edit: rows },
    metadatas: {
      ...configuration.metadatas,
      whyChooseTour: {
        ...metadata,
        edit: {
          ...metadata?.edit,
          label: 'Por qué elegir este tour',
          description: 'Opcional. Explica las razones para elegir este recorrido en 2 o 3 frases (máximo 600 caracteres). Aparece debajo de la introducción, con un título automático, en el idioma de este tour.',
          visible: true,
        },
      },
    },
  });
}

/** Configure general fields and keep the itinerary image outside nested tabs. */
export async function configureTourGeneralFields(strapi: any) {
  await configureTourWhyChooseField(strapi);
  const service = strapi.plugin('content-manager').service('components');
  const contentType = service.findComponent('tours.maps');
  if (!contentType?.attributes.imagenRecorrido) return;
  const configuration = await service.findConfiguration(contentType);
  const rows = configuration.layouts.edit
    .map((row: any[]) => row.filter((field) => field.name !== 'imagenRecorrido'))
    .filter((row: any[]) => row.length);
  const tabIndex = rows.findIndex((row: any[]) => row.some((field) => field.name === 'mapstops'));
  rows.splice(tabIndex >= 0 ? tabIndex : rows.length, 0, [{ name: 'imagenRecorrido', size: 12 }]);
  const metadata = configuration.metadatas.imagenRecorrido;
  await service.updateConfiguration(contentType, {
    ...configuration,
    layouts: { ...configuration.layouts, edit: rows },
    metadatas: {
      ...configuration.metadatas,
      imagenRecorrido: {
        ...metadata,
        edit: {
          ...metadata?.edit,
          label: 'Imagen del recorrido',
          description: 'Imagen del itinerario completo para la vista previa del tour. Opcional, una imagen por idioma.',
          visible: true,
        },
      },
    },
  });
}
