import { APP, APP_PATHS } from "@/lib/app-links";

/**
 * Apple's Universal Links file: lets the iOS app open event, film and ticket links when it's
 * installed (Safari shows the site otherwise). Needs APPLE_TEAM_ID; until then there is no file.
 */
export function GET() {
  if (!APP.appleTeamId) return new Response("Not found", { status: 404 });
  const appID = `${APP.appleTeamId}.${APP.iosBundleId}`;
  return Response.json(
    {
      applinks: { details: [{ appIDs: [appID], components: APP_PATHS.map((p) => ({ "/": p })) }] },
      webcredentials: { apps: [appID] },
    },
    { headers: { "Cache-Control": "public, max-age=3600" } },
  );
}
