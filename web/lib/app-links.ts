import { SITE } from "@/lib/site";

/**
 * The Android and iOS apps, as the site advertises and links to them. Everything comes from
 * the host's environment, so the client sets their own store listings and signing keys:
 *
 *   APP_STORE_URL          https://apps.apple.com/app/id…       (store button, iOS banner)
 *   PLAY_STORE_URL         https://play.google.com/store/apps/details?id=…
 *   IOS_APP_ID             the numeric App Store id              (Safari's own app banner)
 *   IOS_BUNDLE_ID          default com.grandstand.tickets
 *   APPLE_TEAM_ID          10-character Apple team id            (Universal Links)
 *   ANDROID_PACKAGE        default com.grandstand.tickets
 *   ANDROID_CERT_SHA256    signing certificate fingerprint(s), comma separated (App Links)
 *
 * Until a store URL is set, "Get the app" leads to /app, which says the app is coming soon.
 */
const env = (k: string) => (process.env[k] ?? "").trim();
const https = (v: string) => (/^https:\/\/[^\s"'<>]+$/.test(v) ? v : "");

export const APP = {
  appStoreUrl: https(env("APP_STORE_URL")),
  playStoreUrl: https(env("PLAY_STORE_URL")),
  iosAppId: /^\d{6,12}$/.test(env("IOS_APP_ID")) ? env("IOS_APP_ID") : "",
  iosBundleId: env("IOS_BUNDLE_ID") || "com.grandstand.tickets",
  appleTeamId: /^[A-Z0-9]{10}$/.test(env("APPLE_TEAM_ID")) ? env("APPLE_TEAM_ID") : "",
  androidPackage: env("ANDROID_PACKAGE") || "com.grandstand.tickets",
  androidFingerprints: env("ANDROID_CERT_SHA256")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter((s) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(s)),
  /** The page that explains the app and links to the stores. */
  pageUrl: `${SITE.url}/app`,
};

export const appReleased = () => !!(APP.appStoreUrl || APP.playStoreUrl);

/** Site paths the app opens itself when it's installed (Universal Links / App Links). */
export const APP_PATHS = ["/events/*", "/movies/*", "/book/*", "/bookings", "/bookings/*"];
