import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { api, ApiError } from './api';
import { useAuth } from './auth';
import { fromServer, ticketsKey, upsert, type SavedTickets } from './offline-tickets';
import { readJson, remove, writeJson } from './storage';
import type { BookingDetail } from './types';

/**
 * The person's upcoming tickets, from the phone first and then the server. Opens instantly and
 * works with no signal; syncs on launch, when the app comes back to the front, and after booking.
 */
interface TicketsState {
  saved: SavedTickets | null;
  syncing: boolean;
  error: string | null;
  sync(): Promise<void>;
  remember(b: BookingDetail): Promise<void>;
  find(ref: string): BookingDetail | undefined;
}

const Ctx = createContext<TicketsState | null>(null);

export function TicketsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  // Kept with its owner, so a different account never sees the last one's tickets.
  const [stored, setSaved] = useState<SavedTickets | null>(null);
  const saved = stored && stored.userId === userId ? stored : null;
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const current = useRef<SavedTickets | null>(null);
  useEffect(() => {
    current.current = saved;
  }, [saved]);

  const store = useCallback(async (next: SavedTickets) => {
    setSaved(next);
    await writeJson(ticketsKey(next.userId), next);
  }, []);

  const sync = useCallback(async () => {
    if (!userId) return;
    setSyncing(true);
    try {
      const r = await api.tickets();
      await store(fromServer(userId, r.syncedAt, r.bookings));
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError && e.offline ? 'Offline: showing tickets saved on this phone.' : e instanceof Error ? e.message : 'Could not sync.');
    } finally {
      setSyncing(false);
    }
  }, [userId, store]);

  // Load what's on the phone for this account, then sync.
  useEffect(() => {
    let live = true;
    if (!userId) return;
    readJson<SavedTickets>(ticketsKey(userId)).then((s) => {
      if (live && s?.userId === userId) setSaved(s);
      if (live) void sync();
    });
    return () => {
      live = false;
    };
  }, [userId, sync]);

  // A signed-out phone keeps no one's tickets.
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (last.current && last.current !== userId) void remove(ticketsKey(last.current));
    last.current = userId;
  }, [userId]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void sync());
    return () => sub.remove();
  }, [sync]);

  const value = useMemo<TicketsState>(
    () => ({
      saved,
      syncing,
      error,
      sync,
      async remember(b) {
        if (!userId) return;
        const base = current.current ?? { userId, syncedAt: new Date().toISOString(), bookings: [] };
        await store(upsert(base, b));
      },
      find: (ref) => saved?.bookings.find((b) => b.ref === ref),
    }),
    [saved, syncing, error, sync, store, userId],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTickets() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useTickets outside TicketsProvider');
  return v;
}
