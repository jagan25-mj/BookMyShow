import { z } from "zod";
import { body, err, ok, publicUser } from "@/lib/api";
import { signUpWithPassword } from "@/lib/mobile-auth";
import { clientIp, hit } from "@/lib/rate-limit";
import { withProfile } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Creates an account (the same accounts as the website) and signs it in. */
export async function POST(req: Request) {
  const parsed = z
    .object({
      name: z.string().trim().min(1, "Enter your name.").max(80),
      email: z.string().trim().email("Enter a valid email.").max(254),
      password: z.string().min(8, "Use a password of at least 8 characters.").max(128),
    })
    .safeParse(await body(req));
  if (!parsed.success) return err(400, "BAD_INPUT", parsed.error.issues[0]?.message ?? "Check the form and try again.");
  if (!(await hit(`signup:ip:${await clientIp()}`, 5, 60 * 60_000))) return err(429, "RATE_LIMITED", "Too many new accounts from here. Try again later.");
  const r = await signUpWithPassword(parsed.data.name, parsed.data.email.toLowerCase(), parsed.data.password);
  if (!r.ok) return err(r.status, r.code, r.message);
  return ok({ token: r.token, user: publicUser(await withProfile(r.user)) }, { status: 201 });
}
