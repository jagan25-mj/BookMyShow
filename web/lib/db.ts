import { neon } from "@neondatabase/serverless";

/** Postgres over HTTP. Every booking change is one call to a database function, so no transactions are held open here. */
export const sql = neon(process.env.DATABASE_URL!);

/** The error code a booking function raised (e.g. "SEAT_UNAVAILABLE"), if that is what failed. */
export function dbErrorCode(err: unknown): string | null {
  const msg = err instanceof Error ? err.message : String(err);
  const m = /\b([A-Z][A-Z_]{3,})\b/.exec(msg);
  return m ? m[1] : null;
}
