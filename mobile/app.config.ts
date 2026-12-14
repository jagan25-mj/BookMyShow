import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * app.json plus what depends on the site the build talks to: the API address, and the
 * Universal Links / App Links that open the site's event, film and ticket links in the app.
 * EXPO_PUBLIC_API_URL picks the site (eas.json sets it per build profile).
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const apiUrl = (process.env.EXPO_PUBLIC_API_URL || (config.extra as { apiUrl?: string } | undefined)?.apiUrl || 'https://grandstand-82jz.onrender.com').replace(/\/+$/, '');
  const host = new URL(apiUrl).host;
  const paths = ['/events/', '/movies/', '/book/', '/bookings'];
  return {
    ...(config as ExpoConfig),
    ios: { ...config.ios, associatedDomains: [`applinks:${host}`, `webcredentials:${host}`] },
    android: {
      ...config.android,
      intentFilters: [
        {
          action: 'VIEW',
          autoVerify: true,
          data: paths.map((pathPrefix) => ({ scheme: 'https', host, pathPrefix })),
          category: ['BROWSABLE', 'DEFAULT'],
        },
      ],
    },
    extra: { ...config.extra, apiUrl },
  };
};
