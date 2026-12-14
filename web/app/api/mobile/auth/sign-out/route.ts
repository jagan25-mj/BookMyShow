import { ok } from "@/lib/api";
import { bearerToken, signOutToken } from "@/lib/mobile-auth";

export const dynamic = "force-dynamic";

/** Ends the app's session on the auth server. Always succeeds, so the app can forget its token. */
export async function POST(req: Request) {
  const token = bearerToken(req);
  if (token) await signOutToken(token);
  return ok({ ok: true });
}
