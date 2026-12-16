import { sql } from "@/lib/db";

/** When a source was last read successfully, or null. */
export async function lastSynced(key: string): Promise<Date | null> {
  const r = (await sql`select synced_at, ok from sync_state where key = ${key}`)[0];
  return r ? new Date(r.synced_at) : null;
}

export async function markSynced(key: string, ok: boolean, note: string): Promise<void> {
  await sql`insert into sync_state (key, synced_at, ok, note) values (${key}, now(), ${ok}, ${note.slice(0, 500)})
            on conflict (key) do update set synced_at = excluded.synced_at, ok = excluded.ok, note = excluded.note`;
}

/**
 * True when the key was synced less than `ms` ago. A failed sync counts too, so a source that is
 * down is tried again after `retryMs` (default: the same wait), not on every page view.
 */
export async function fresh(key: string, ms: number, retryMs = ms): Promise<boolean> {
  const r = (await sql`select synced_at, ok from sync_state where key = ${key}`)[0];
  if (!r) return false;
  return Date.now() - new Date(r.synced_at).getTime() < (r.ok ? ms : retryMs);
}

const running = new Map<string, Promise<void>>();

/**
 * Runs a sync at most once at a time per key on this server, and records how it went. Errors
 * are recorded, not thrown: a source being down must never break a page.
 */
export function runOnce(key: string, job: () => Promise<string>): Promise<void> {
  const busy = running.get(key);
  if (busy) return busy;
  const p = (async () => {
    try {
      await markSynced(key, true, `running since ${new Date().toISOString()}`);
      const note = await job();
      await markSynced(key, true, note);
    } catch (err) {
      console.error(`sync ${key} failed:`, err);
      await markSynced(key, false, err instanceof Error ? err.message : String(err)).catch(() => {});
    } finally {
      running.delete(key);
    }
  })();
  running.set(key, p);
  return p;
}

export const isRunning = (key: string) => running.has(key);
