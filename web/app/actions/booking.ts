"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbErrorCode, sql } from "@/lib/db";
import { hit } from "@/lib/rate-limit";
import { currentUser } from "@/lib/session";

const MESSAGES: Record<string, string> = {
  AUTH_REQUIRED: "Please sign in to book.",
  NOT_ON_SALE: "Tickets for this show are not on sale any more.",
  BAD_SEAT_COUNT: "Pick between 1 and 10 seats.",
  RATE_LIMITED: "Too many attempts. Wait a few minutes and try again.",
  SEAT_UNAVAILABLE: "Someone else just took one of those seats. The map is updated; pick again.",
  HOLD_NOT_FOUND: "That hold isn't yours or no longer exists.",
  HOLD_EXPIRED: "Your 10 minutes ran out and the seats were released. Pick them again.",
  SEAT_CONFLICT: "Your seats changed while you were booking. Please pick them again.",
  BOOKING_NOT_FOUND: "Booking not found.",
  TOO_LATE_TO_CANCEL: "Bookings can be cancelled up to 24 hours before the start.",
};
const friendly = (err: unknown) => {
  const code = dbErrorCode(err);
  if (code && MESSAGES[code]) return { error: MESSAGES[code], code };
  console.error(err);
  return { error: "Something went wrong. Please try again.", code: "UNKNOWN" };
};

const uuid = z.string().uuid();
const seatList = z.array(z.number().int().min(0).max(200000)).min(1).max(20);
/** Offer codes are 4-20 letters and digits (the promotions table's own check). */
const promoCode = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{4,20}$/);
const bookingRef = z.string().regex(/^GS-[A-Z0-9]{8}$/);
const cleanPromo = (promo: unknown): string | null => {
  const p = promoCode.safeParse(promo);
  return p.success ? p.data : null;
};

export type HoldResult = { ok: true; holdId: string; expiresAt: string } | { ok: false; error: string; code: string };

/** Holds the seats for 10 minutes, all of them or none. The database decides; the page only asks. */
export async function holdSeats(eventId: string, seats: number[]): Promise<HoldResult> {
  const user = await currentUser();
  if (!user) return { ok: false, error: MESSAGES.AUTH_REQUIRED, code: "AUTH_REQUIRED" };
  const parsed = z.object({ eventId: uuid, seats: seatList }).safeParse({ eventId, seats });
  if (!parsed.success) return { ok: false, error: MESSAGES.BAD_SEAT_COUNT, code: "BAD_SEAT_COUNT" };
  try {
    const rows = await sql`select * from hold_seats(${user.id}::uuid, ${eventId}::uuid, ${seats}::int[])`;
    return { ok: true, holdId: rows[0].hold_id, expiresAt: new Date(rows[0].expires_at).toISOString() };
  } catch (err) {
    return { ok: false, ...friendly(err) };
  }
}

export async function releaseHold(holdId: string): Promise<void> {
  const user = await currentUser();
  if (!user || !uuid.safeParse(holdId).success) return;
  await sql`select release_hold(${user.id}::uuid, ${holdId}::uuid)`;
}

export type Quote = { seats: number; fees: number; tax: number; discount: number; total: number; promoOk: boolean };

/** Price of a hold, computed by the database from its own prices. */
export async function quoteHold(holdId: string, promo: string | null): Promise<Quote | null> {
  const user = await currentUser();
  if (!user || !uuid.safeParse(holdId).success) return null;
  const code = cleanPromo(promo);
  // Slow down guessing offer codes: a code that isn't well formed never reaches the database.
  if (code && !hit(`promo:${user.id}`, 20, 10 * 60_000)) return null;
  const rows = await sql`
    select q.* from seat_reservations r, price_quote(r.event_id, r.seat_indexes, ${code}) q
     where r.id = ${holdId} and r.user_id = ${user.id}`;
  const q = rows[0];
  if (!q) return null;
  const n = (k: string) => Number(q[k]);
  return { seats: n("seats_paise"), fees: n("fees_paise"), tax: n("tax_paise"), discount: n("discount_paise"), promoOk: q.promo_ok, total: n("seats_paise") + n("fees_paise") + n("tax_paise") - n("discount_paise") };
}

/**
 * Turns the hold into a booking. No payment is taken yet: the booking is recorded as
 * "payment not required". This is where an online payment step will go.
 */
export async function confirmBooking(holdId: string, promo: string | null): Promise<{ error: string } | never> {
  const user = await currentUser();
  if (!user) return { error: MESSAGES.AUTH_REQUIRED };
  if (!uuid.safeParse(holdId).success) return { error: MESSAGES.HOLD_NOT_FOUND };
  let ref: string;
  try {
    const rows = await sql`select confirm_booking(${user.id}::uuid, ${holdId}::uuid, ${cleanPromo(promo)}) as ref`;
    ref = rows[0].ref;
  } catch (err) {
    return { error: friendly(err).error };
  }
  revalidatePath("/bookings");
  redirect(`/bookings/${ref}?new=1`);
}

export async function cancelBooking(ref: string): Promise<{ error?: string; ok?: boolean }> {
  const user = await currentUser();
  if (!user) return { error: MESSAGES.AUTH_REQUIRED };
  if (!bookingRef.safeParse(ref).success) return { error: MESSAGES.BOOKING_NOT_FOUND };
  try {
    await sql`select cancel_booking(${user.id}::uuid, ${ref}, false)`;
  } catch (err) {
    return { error: friendly(err).error };
  }
  revalidatePath(`/bookings/${ref}`);
  return { ok: true };
}
