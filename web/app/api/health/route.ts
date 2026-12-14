import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

/** For the host's health check and uptime monitors: 200 when the database answers, 503 when it doesn't. */
export async function GET() {
  const started = Date.now();
  try {
    await sql`select 1`;
    return Response.json({ ok: true, db: "up", ms: Date.now() - started }, { headers: { "cache-control": "no-store" } });
  } catch {
    return Response.json({ ok: false, db: "down", ms: Date.now() - started }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
