import { createHash } from "node:crypto";
import { memo, forget } from "@/lib/memo";
import { SITE } from "@/lib/site";
import { bearerFrom, isSessionToken, tokenFromSetCookie } from "@/lib/session-token";

export { isSessionToken };

/**
 * Sign-in for the mobile app, on the same Neon Auth accounts as the website.
 *
 * The app has no cookie jar, so it keeps the signed session token Neon Auth issues (the value
 * of its session cookie) and sends it as `Authorization: Bearer <token>`. The server turns it
 * back into the cookie Neon Auth expects. Sessions therefore expire, refresh and get revoked
 * exactly like the website's: signing out ends the session on the auth server.
 */
const COOKIE = "__Secure-neon-auth.session_token";
const base = () => (process.env.NEON_AUTH_BASE_URL ?? "").trim().replace(/\/+$/, "");

export interface AuthUser { id: string; email: string; name: string }
export type AuthResult = { ok: true; token: string; user: AuthUser } | { ok: false; status: number; code: string; message: string };

function tokenFrom(res: Response): string | null {
  return tokenFromSetCookie(typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [res.headers.get("set-cookie") ?? ""]);
}

async function call(path: string, init: { method: "GET" | "POST"; body?: unknown; token?: string }): Promise<Response> {
  const headers: Record<string, string> = { Origin: SITE.url, "x-neon-auth-client": "grandstand-mobile" };
  if (init.body !== undefined) headers["content-type"] = "application/json";
  if (init.token) headers.Cookie = `${COOKIE}=${init.token}`;
  return fetch(`${base()}${path}`, {
    method: init.method,
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
}

async function credentials(path: "/sign-in/email" | "/sign-up/email", body: Record<string, string>): Promise<AuthResult> {
  let res: Response;
  try {
    res = await call(path, { method: "POST", body });
  } catch {
    return { ok: false, status: 503, code: "AUTH_UNAVAILABLE", message: "Sign-in is unavailable right now. Try again in a minute." };
  }
  const json = (await res.json().catch(() => null)) as { user?: { id?: string; email?: string; name?: string }; code?: string; message?: string } | null;
  const token = tokenFrom(res);
  if (res.ok && token && json?.user?.id && json.user.email) {
    return { ok: true, token, user: { id: json.user.id, email: json.user.email, name: json.user.name || json.user.email.split("@")[0] } };
  }
  const text = `${json?.code ?? ""} ${json?.message ?? ""}`;
  if (/invalid_email_or_password|invalid email or password/i.test(text)) return { ok: false, status: 401, code: "INVALID_CREDENTIALS", message: "That email and password don't match." };
  if (/already_exists|already exists/i.test(text)) return { ok: false, status: 409, code: "ACCOUNT_EXISTS", message: "An account with that email already exists. Sign in instead." };
  if (/password/i.test(text) && /short|least|length/i.test(text)) return { ok: false, status: 400, code: "WEAK_PASSWORD", message: "Use a password of at least 8 characters." };
  if (res.status === 429) return { ok: false, status: 429, code: "RATE_LIMITED", message: "Too many attempts. Wait a few minutes and try again." };
  console.error("mobile auth failed", path, res.status, json?.code);
  return { ok: false, status: 400, code: "AUTH_FAILED", message: path === "/sign-in/email" ? "Could not sign in." : "Could not create your account." };
}

export const signInWithPassword = (email: string, password: string) => credentials("/sign-in/email", { email, password });
export const signUpWithPassword = (name: string, email: string, password: string) => credentials("/sign-up/email", { name, email, password });

const key = (token: string) => `bearer:${createHash("sha256").update(token).digest("base64url")}`;

/**
 * The account behind a bearer token, or null. Asks the auth server at most once a minute per
 * token per server instance, so a busy app costs the auth server almost nothing.
 */
export async function sessionUser(token: string): Promise<AuthUser | null> {
  if (!isSessionToken(token)) return null;
  return memo(key(token), 60_000, async () => {
    const res = await call("/get-session", { method: "GET", token });
    if (!res.ok) {
      if (res.status >= 500) throw new Error(`auth ${res.status}`); // let memo serve the last good answer
      return null;
    }
    const json = (await res.json().catch(() => null)) as { user?: { id?: string; email?: string; name?: string } } | null;
    const u = json?.user;
    return u?.id && u.email ? { id: u.id, email: u.email, name: u.name || u.email.split("@")[0] } : null;
  });
}

/** Ends the session on the auth server, so the token stops working everywhere at once. */
export async function signOutToken(token: string): Promise<void> {
  if (!isSessionToken(token)) return;
  forget(key(token));
  try {
    await call("/sign-out", { method: "POST", body: {}, token });
  } catch (err) {
    console.error("mobile sign-out failed", err);
  }
}

/** The bearer token of a request, if it carries a well-formed one. */
export const bearerToken = (req: Request): string | null => bearerFrom(req.headers.get("authorization"));
