import { API_VERSION, ok } from "@/lib/api";
import { SITE, paymentsEnabled } from "@/lib/site";

export const dynamic = "force-dynamic";

/**
 * What the app needs to know about this server before anything else: the API version (so old
 * app builds can be told to update), the brand and whether online payment is on.
 */
export async function GET() {
  return ok(
    {
      apiVersion: API_VERSION,
      minAppVersion: (process.env.MOBILE_MIN_VERSION ?? "1.0.0").trim(),
      site: { name: SITE.name, url: SITE.url, supportEmail: SITE.supportEmail, company: SITE.company },
      payments: paymentsEnabled(),
    },
    { cache: "public, max-age=60, s-maxage=60" },
  );
}
