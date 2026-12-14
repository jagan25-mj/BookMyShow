import { bearerUser, type User } from "@/lib/session";
import { statusFor } from "@/lib/session-token";

/**
 * Helpers for the mobile app's JSON API (/api/mobile/*). Every answer is JSON, never cached
 * by shared caches unless a route says so, and errors carry a stable `code` the app can act on.
 */
export const API_VERSION = 1;

const NO_STORE = { "Cache-Control": "private, no-store" };

export function ok(body: unknown, init: { status?: number; cache?: string } = {}): Response {
  return Response.json(body, { status: init.status ?? 200, headers: init.cache ? { "Cache-Control": init.cache } : NO_STORE });
}

export function err(status: number, code: string, error: string): Response {
  return Response.json({ error, code }, { status, headers: NO_STORE });
}

export const unauthorized = () => err(401, "AUTH_REQUIRED", "Please sign in.");

/** Status for a failed booking step: the app shows `error` and may act on `code`. */
export function failure(f: { error: string; code: string }): Response {
  return err(statusFor(f.code), f.code, f.error);
}

/** Reads a JSON body of at most 16 KB, or null. */
export async function body(req: Request): Promise<Record<string, unknown> | null> {
  const text = await req.text().catch(() => "");
  if (!text || text.length > 16_384) return null;
  try {
    const v = JSON.parse(text);
    return v && typeof v === "object" && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

/** Runs a handler that needs a signed-in user. Auth server trouble becomes a 503, not a sign-out. */
export async function withUser(req: Request, handler: (user: User) => Promise<Response>): Promise<Response> {
  let user: User | null;
  try {
    user = await bearerUser(req);
  } catch (e) {
    console.error("bearer check failed", e);
    return err(503, "AUTH_UNAVAILABLE", "We couldn't check your sign-in just now. Try again in a minute.");
  }
  if (!user) return unauthorized();
  return handler(user);
}

export const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export const publicUser = (u: User) => ({ id: u.id, name: u.name, email: u.email, role: u.role, city: u.city });
