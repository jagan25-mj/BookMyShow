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

const query = neon(connectionString());

/** Failures where the request never reached the database, so sending it again cannot run it twice. */
const CONNECT_ERRORS = new Set(["UND_ERR_CONNECT_TIMEOUT", "ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "ETIMEDOUT", "ENETUNREACH"]);
function neverSent(err: unknown): boolean {
  for (let e: unknown = err, i = 0; e && i < 5; e = (e as { cause?: unknown }).cause, i++) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === "string" && CONNECT_ERRORS.has(code)) return true;
  }
  return false;
}

/**
 * Postgres over HTTP. Every booking change is one call to a database function, so no transactions are held open here.
 * A query that could not connect (the database waking from sleep, a network blip) is tried twice more.
 */
export async function sql(strings: TemplateStringsArray, ...values: unknown[]): Promise<Record<string, any>[]> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await query(strings, ...values);
    } catch (err) {
      if (attempt >= 2 || !neverSent(err)) throw err;
      await new Promise((r) => setTimeout(r, 300 * 2 ** attempt));
    }
  }
}

/** The error code a booking function raised (e.g. "SEAT_UNAVAILABLE"), if that is what failed. */
export function dbErrorCode(err: unknown): string | null {
  const msg = err instanceof Error ? err.message : String(err);
  const m = /\b([A-Z][A-Z_]{3,})\b/.exec(msg);
  return m ? m[1] : null;
}
