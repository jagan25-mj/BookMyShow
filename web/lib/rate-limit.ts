import { headers } from "next/headers";

/**
 * Fixed-window counters kept in this server's memory: enough to slow password guessing and
 * code guessing on a single instance. Each key allows `limit` hits per `windowMs`.
 */
const buckets = new Map<string, { count: number; resetAt: number }>();
const MAX_KEYS = 50_000;

export function hit(key: string, limit: number, windowMs: number): boolean {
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
