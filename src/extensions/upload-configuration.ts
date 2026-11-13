import type { Core } from '@strapi/strapi';

// Config files also run during `strapi build`, before runtime secrets exist.
// Validate R2 only when starting the server, using the resolved plugin config.
export function validateUploadConfiguration(strapi: Core.Strapi) {
  const upload = strapi.config.get<{
    provider?: string;
    providerOptions?: {
      accessKeyId?: string;
      secretAccessKey?: string;
      endpoint?: string;
      params?: { Bucket?: string };
    };
  }>('plugin::upload');

  if (upload?.provider !== 'strapi-provider-cloudflare-r2') return;

  const options = upload.providerOptions;
  const required = {
    CF_ACCESS_KEY_ID: options?.accessKeyId,
    CF_ACCESS_SECRET: options?.secretAccessKey,
    CF_ENDPOINT: options?.endpoint,
    CF_BUCKET: options?.params?.Bucket,
  };
  const missing = Object.entries(required).filter(([, value]) => !value).map(([name]) => name);
  if (missing.length > 0) {
    throw new Error(`Falta configurar Cloudflare R2: ${missing.join(', ')}.`);
  }
}
