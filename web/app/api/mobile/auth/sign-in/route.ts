import { z } from "zod";
import { body, err, ok, publicUser } from "@/lib/api";
import { signInWithPassword } from "@/lib/mobile-auth";
import { clientIp, hit } from "@/lib/rate-limit";
import { withProfile } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Email and password sign-in for the app. Answers { token, user }; the app sends the token as a Bearer. */
export async function POST(req: Request) {
  const parsed = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(128) }).safeParse(await body(req));
  if (!parsed.success) return err(400, "BAD_INPUT", "Enter your email and password.");
  const email = parsed.data.email.toLowerCase();
  if (!(await hit(`signin:ip:${await clientIp()}`, 20, 15 * 60_000)) || !(await hit(`signin:email:${email}`, 8, 15 * 60_000))) {
    return err(429, "RATE_LIMITED", "Too many sign-in attempts. Wait 15 minutes and try again.");
  }
  const r = await signInWithPassword(email, parsed.data.password);
  if (!r.ok) return err(r.status, r.code, r.message);
  return ok({ token: r.token, user: publicUser(await withProfile(r.user)) });
}
