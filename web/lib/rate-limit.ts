import { headers } from "next/headers";

/**
 * Fixed-window counters. Each key allows `limit` hits per `windowMs`.
 *
 * With UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN set, counters live in Redis and are
 * shared by every server instance (needed once the site runs on more than one). Without them,
 * or if Redis can't be reached, each instance counts in its own memory.
 */
const buckets = new Map<string, { count: number; resetAt: number }>();
const MAX_KEYS = 50_000;

export async function hit(key: string, limit: number, windowMs: number): Promise<boolean> {
  const shared = await sharedHit(key, windowMs);
  return shared === null ? memoryHit(key, limit, windowMs) : shared <= limit;
}

async function sharedHit(key: string, windowMs: number): Promise<number | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  const k = `rl:${key}:${Math.floor(Date.now() / windowMs)}`;
  try {
    const res = await fetch(`${url.replace(/\/+$/, "")}/pipeline`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify([["INCR", k], ["PEXPIRE", k, String(windowMs)]]),
      signal: AbortSignal.timeout(1500),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const out = (await res.json()) as Array<{ result?: number }>;
    return typeof out[0]?.result === "number" ? out[0].result : null;
  } catch {
    return null;
  }
}

function memoryHit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    if (buckets.size >= MAX_KEYS) {
      for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
      if (buckets.size >= MAX_KEYS) buckets.clear();
    }
    b = { count: 0, resetAt: now + windowMs };
    buckets.set(key, b);
  }
  b.count++;
  return b.count <= limit;
}

/** The caller's IP, as the hosting proxy reports it (first X-Forwarded-For entry). */
export async function clientIp(): Promise<string> {
  const h = await headers();
  const fwd = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || h.get("x-real-ip") || "unknown";
}

/** For tests. */
export function resetRateLimits(): void {
  buckets.clear();
}
