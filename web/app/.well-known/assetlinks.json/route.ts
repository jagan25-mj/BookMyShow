import { APP } from "@/lib/app-links";

/**
 * Android's App Links file: lets the Android app open event, film and ticket links when it's
 * installed. Needs ANDROID_CERT_SHA256 (from Play Console › App integrity); until then, none.
 */
export function GET() {
  if (!APP.androidFingerprints.length) return new Response("Not found", { status: 404 });
  return Response.json(
    [
      {
        relation: ["delegate_permission/common.handle_all_urls", "delegate_permission/common.get_login_creds"],
        target: { namespace: "android_app", package_name: APP.androidPackage, sha256_cert_fingerprints: APP.androidFingerprints },
      },
    ],
    { headers: { "Cache-Control": "public, max-age=3600" } },
  );
}
