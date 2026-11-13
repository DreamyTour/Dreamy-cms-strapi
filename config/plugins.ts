import type { Core } from '@strapi/strapi';

const config = ({ env }: Core.Config.Shared.ConfigParams): Core.Config.Plugin => {
  const r2Variables = ['CF_ACCESS_KEY_ID', 'CF_ACCESS_SECRET', 'CF_ENDPOINT', 'CF_BUCKET'];
  const missingR2Variables = r2Variables.filter((name) => !env(name));
  const isProduction = env('NODE_ENV', 'development') === 'production';
  const provider = env(
    'UPLOAD_PROVIDER',
    isProduction || missingR2Variables.length === 0 ? 'strapi-provider-cloudflare-r2' : 'local',
  );

  if (provider !== 'local' && provider !== 'strapi-provider-cloudflare-r2') {
    throw new Error('UPLOAD_PROVIDER debe ser local o strapi-provider-cloudflare-r2.');
  }

  return {
    seo: {
      enabled: true,
    },
    upload: {
      config: {
        provider,
        ...(provider === 'strapi-provider-cloudflare-r2' ? {
          providerOptions: {
            accessKeyId: env('CF_ACCESS_KEY_ID'),
            secretAccessKey: env('CF_ACCESS_SECRET'),
            endpoint: env('CF_ENDPOINT'),
            region: 'auto',
            params: {
              Bucket: env('CF_BUCKET'),
            },
            cloudflarePublicAccessUrl: env('CF_PUBLIC_ACCESS_URL'),
            pool: false,
          },
        } : {}),
        actionOptions: {
          upload: {},
          uploadStream: {},
          delete: {},
        },
      },
    },
  };
};

export default config;

