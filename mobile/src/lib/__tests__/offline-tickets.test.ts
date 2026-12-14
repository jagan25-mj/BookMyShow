import { fromServer, prune, syncedLabel, upsert, usableTickets } from '../offline-tickets';
import type { BookingDetail } from '../types';

const now = Date.parse('2026-06-01T12:00:00Z');
const booking = (ref: string, startsAt: string, extra: Partial<BookingDetail> = {}): BookingDetail => ({
  id: ref, ref, status: 'confirmed', payment: 'not_required', total_paise: 100, created_at: startsAt, title: ref, starts_at: startsAt,
  venue_name: 'V', city: 'C', seats: 1, hero_hue: 0, category_slug: 'sports', event_id: 'e', seats_paise: 100, fees_paise: 0,
  tax_paise: 0, discount_paise: 0, promo_code: null, refund_paise: 0, address: null, format: null, language: null,
  tickets: [{ code: `${ref}-1`, status: 'valid', checked_in_at: null, seat_code: 'S', section: '1', row_label: 'A', seat_number: 1, label: 'Std', price_paise: 100 }],
  ...extra,
});

describe('offline tickets', () => {
  it('keeps shows until 12 hours after they start, soonest first', () => {
    const list = prune([booking('LATER', '2026-06-03T10:00:00Z'), booking('OLD', '2026-05-30T10:00:00Z'), booking('TONIGHT', '2026-06-01T02:00:00Z')], now);
    expect(list.map((b) => b.ref)).toEqual(['TONIGHT', 'LATER']);
  });

  it('takes the server list as the truth on sync', () => {
    const saved = fromServer('u1', '2026-06-01T11:00:00Z', [booking('A', '2026-06-02T10:00:00Z')], now);
    expect(saved).toMatchObject({ userId: 'u1', bookings: [{ ref: 'A' }] });
  });

  it('adds or replaces one booking', () => {
    const saved = fromServer('u1', 'x', [booking('A', '2026-06-02T10:00:00Z')], now);
    const next = upsert(saved, booking('A', '2026-06-02T10:00:00Z', { status: 'cancelled' }), now);
    expect(next.bookings).toHaveLength(1);
    expect(next.bookings[0].status).toBe('cancelled');
    expect(upsert(next, booking('B', '2026-06-01T20:00:00Z'), now).bookings.map((b) => b.ref)).toEqual(['B', 'A']);
  });

  it('offers no usable tickets for a cancelled booking or void ticket', () => {
    expect(usableTickets(booking('A', '2026-06-02T10:00:00Z', { status: 'cancelled' }))).toHaveLength(0);
    const b = booking('B', '2026-06-02T10:00:00Z');
    b.tickets[0].status = 'void';
    expect(usableTickets(b)).toHaveLength(0);
  });

  it('describes how fresh the copy is', () => {
    expect(syncedLabel(null, now)).toBe('Not synced yet');
    expect(syncedLabel('2026-06-01T11:59:30Z', now)).toBe('Synced just now');
    expect(syncedLabel('2026-06-01T11:45:00Z', now)).toBe('Synced 15 min ago');
    expect(syncedLabel('2026-06-01T09:00:00Z', now)).toBe('Synced 3 h ago');
  });
});
