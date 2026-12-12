import { neon } from "@neondatabase/serverless";

/**
 * The connection string, forgiving the usual paste mistakes in a hosting dashboard:
 * surrounding quotes or spaces, a leading "DATABASE_URL=", or a whole `psql '…'` command.
 */
function connectionString(): string {
  let v = (process.env.DATABASE_URL ?? "").trim();
  v = v.replace(/^DATABASE_URL\s*=\s*/, "").trim();
  const inside = /(postgres(?:ql)?:\/\/[^\s'"]+)/.exec(v);
  if (inside) v = inside[1];
  if (!/^postgres(ql)?:\/\/[^:@/\s]+(:[^@\s]*)?@[^/\s]+\/[^?\s]+/.test(v)) {
    // Say what is wrong without printing the password or host.
    const shape = (process.env.DATABASE_URL ?? "")
      .replace(/:\/\/([^:@/]+):[^@]*@/, "://$1:***@")
      .replace(/@([^/?]+)/, "@<host>")
      .slice(0, 40);
    console.error(`DATABASE_URL does not look like postgresql://user:password@host/database (length ${(process.env.DATABASE_URL ?? "").length}, starts: ${JSON.stringify(shape)})`);
  }
  return v;
}

/** Postgres over HTTP. Every booking change is one call to a database function, so no transactions are held open here. */
export const sql = neon(connectionString());

/** The error code a booking function raised (e.g. "SEAT_UNAVAILABLE"), if that is what failed. */
export function dbErrorCode(err: unknown): string | null {
  const msg = err instanceof Error ? err.message : String(err);
  const m = /\b([A-Z][A-Z_]{3,})\b/.exec(msg);
  return m ? m[1] : null;
}
