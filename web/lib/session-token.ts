/**
 * The mobile app's session token: the signed value of Neon Auth's session cookie,
 * "<session id>.<url-encoded signature>". Anything else is refused before any network call.
 */
export const isSessionToken = (t: unknown): t is string =>
  typeof t === "string" && t.length <= 300 && /^[A-Za-z0-9_-]{16,128}\.[A-Za-z0-9%._~+/=-]{16,200}$/.test(t);

/** The token from a Set-Cookie list, or null. */
export function tokenFromSetCookie(cookies: string[]): string | null {
  for (const c of cookies) {
    const m = /(?:^|[\s,])(?:__Secure-)?neon-auth\.session_token=([^;]+)/.exec(c);
    if (m && isSessionToken(m[1])) return m[1];
  }
  return null;
}

/** The well-formed bearer token in an Authorization header value, or null. */
export function bearerFrom(header: string | null): string | null {
  const m = /^Bearer\s+(\S+)$/i.exec(header ?? "");
  return m && isSessionToken(m[1]) ? m[1] : null;
}

/** HTTP status for a booking step's error code, so the app can tell "taken" from "sign in" from "broken". */
export function statusFor(code: string): number {
  if (code === "AUTH_REQUIRED") return 401;
  if (code === "RATE_LIMITED") return 429;
  if (code === "HOLD_NOT_FOUND" || code === "BOOKING_NOT_FOUND") return 404;
  if (code === "SEAT_UNAVAILABLE" || code === "SEAT_CONFLICT" || code === "HOLD_EXPIRED") return 409;
  if (code === "PAYMENT_REQUIRED") return 402;
  if (code === "UNKNOWN" || code === "PAYMENT_START_FAILED") return 500;
  return 400;
}
