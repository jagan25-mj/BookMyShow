import type { BookingDetail } from './types';

/**
 * Tickets saved on the phone so they open at the gate without a signal. Saved per account,
 * replaced on every successful sync, and kept until 12 hours after each show starts.
 */
export interface SavedTickets {
  userId: string;
  syncedAt: string;
  bookings: BookingDetail[];
}

export const ticketsKey = (userId: string) => `tickets:v1:${userId}`;
const KEEP_AFTER_START_MS = 12 * 3600_000;

/** Drops bookings whose show is long over, newest show last-to-first by start time. */
export function prune(bookings: BookingDetail[], now = Date.now()): BookingDetail[] {
  return bookings
    .filter((b) => new Date(b.starts_at).getTime() + KEEP_AFTER_START_MS > now)
    .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());
}

/**
 * Merges a fresh server list into what is saved. The server is the truth for every booking it
 * returns; a booking it no longer lists (cancelled elsewhere, or past) is dropped.
 */
export function fromServer(userId: string, syncedAt: string, bookings: BookingDetail[], now = Date.now()): SavedTickets {
  return { userId, syncedAt, bookings: prune(bookings, now) };
}

/** Adds or replaces one booking (just booked, or opened while online). */
export function upsert(saved: SavedTickets, booking: BookingDetail, now = Date.now()): SavedTickets {
  const rest = saved.bookings.filter((b) => b.ref !== booking.ref);
  return { ...saved, bookings: prune([...rest, booking], now) };
}

/** Tickets that still let someone in: the booking is confirmed and the ticket isn't void. */
export function usableTickets(b: BookingDetail) {
  return b.status === 'confirmed' ? b.tickets.filter((t) => t.status !== 'void') : [];
}

/** "Synced 5 min ago" style label. */
export function syncedLabel(iso: string | null, now = Date.now()): string {
  if (!iso) return 'Not synced yet';
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'Synced just now';
  if (s < 3600) return `Synced ${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `Synced ${Math.floor(s / 3600)} h ago`;
  return `Synced ${Math.floor(s / 86400)} d ago`;
}
