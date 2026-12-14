/**
 * A small in-process cache for public catalogue reads (listings, event pages, seat maps).
 * Each server instance asks the database at most once per key per `ttlMs`, however many
 * visitors arrive, and concurrent misses share one query. Writes made on this instance clear
 * the keys they affect; other instances catch up within the TTL.
 */
type Entry = { value?: unknown; at: number; pending?: Promise<unknown> };
const store = new Map<string, Entry>();
const MAX = 5_000;

export async function memo<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const e = store.get(key);
  if (e && "value" in e && now - e.at < ttlMs) return e.value as T;
  if (e?.pending) return e.pending as Promise<T>;
  const pending = load().then(
    (value) => {
      store.set(key, { value, at: Date.now() });
      return value;
    },
    (err) => {
      // Serve the last good value for a while if the database hiccups.
      if (e && "value" in e && now - e.at < ttlMs * 20) {
        store.set(key, { value: e.value, at: e.at });
        return e.value as T;
      }
      store.delete(key);
      throw err;
    },
  );
  if (store.size >= MAX) store.clear();
  store.set(key, { ...(e ?? { at: 0 }), pending });
  return pending;
}

/** Forgets every key that starts with one of the prefixes ("" forgets everything). */
export function forget(...prefixes: string[]): void {
  for (const k of store.keys()) if (prefixes.some((p) => k.startsWith(p))) store.delete(k);
}
