import { SITE } from "@/lib/site";

/** Who we are, as the OpenStreetMap and other public APIs ask clients to say. */
export const USER_AGENT = `${SITE.name}/1.0 (+${SITE.url})`;

/** GET or POST JSON with a timeout; throws with the status on failure. */
export async function fetchJson<T>(url: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<T> {
  const { timeoutMs = 20_000, headers, ...rest } = init;
  const res = await fetch(url, {
    ...rest,
    headers: { "User-Agent": USER_AGENT, Accept: "application/json", ...(headers ?? {}) },
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return (await res.json()) as T;
}

/** Runs `fn` over items with at most `n` in flight. */
export async function pool<T, R>(items: T[], n: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

export { slugify } from "./parse";
