import type { Core } from '@strapi/strapi';

const config = ({ env }: Core.Config.Shared.ConfigParams) => ({
  // Keep folder selection and uploads together when inserting blog images.
  useLegacyMediaLibrary: env.bool('USE_LEGACY_MEDIA_LIBRARY', true),
});

export default config;
