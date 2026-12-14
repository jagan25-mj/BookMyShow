"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { sendBookingConfirmation, sendCancellation } from "@/lib/email";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbErrorCode, sql } from "@/lib/db";
import { forget } from "@/lib/memo";
import { hit } from "@/lib/rate-limit";
import { currentUser } from "@/lib/session";
import { refundCancelledBooking, settlePayment } from "@/lib/checkout";
import { checkoutSignature, createOrder, isOrderId, isPaymentId, isTestMode, razorpayKeyId, sameSignature } from "@/lib/payments";
import { SITE, paymentsEnabled } from "@/lib/site";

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
  PAYMENT_REQUIRED: "Please pay to confirm these seats.",
  PAYMENT_FAILED: "The payment didn't go through. You haven't been charged; try again.",
  PAYMENT_NOT_CAPTURED: "Your bank hasn't confirmed the payment yet. If money left your account, it will be booked or refunded automatically.",
  PAYMENT_REFUNDED: "The seats could not be booked, so your payment has been refunded. It reaches your account in 5 to 7 working days.",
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
    forget(`seats:${eventId}`);
    return { ok: true, holdId: rows[0].hold_id, expiresAt: new Date(rows[0].expires_at).toISOString() };
  } catch (err) {
    return { ok: false, ...friendly(err) };
  }
}

export async function releaseHold(holdId: string): Promise<void> {
  const user = await currentUser();
  if (!user || !uuid.safeParse(holdId).success) return;
  await sql`select release_hold(${user.id}::uuid, ${holdId}::uuid)`;
  forget("seats:");
}

export type Quote = { seats: number; fees: number; tax: number; discount: number; total: number; promoOk: boolean };

/** Price of a hold, computed by the database from its own prices. */
export async function quoteHold(holdId: string, promo: string | null): Promise<Quote | null> {
  const user = await currentUser();
  if (!user || !uuid.safeParse(holdId).success) return null;
  const code = cleanPromo(promo);
  // Slow down guessing offer codes: a code that isn't well formed never reaches the database.
  if (code && !(await hit(`promo:${user.id}`, 20, 10 * 60_000))) return null;
  const rows = await sql`
    select q.* from seat_reservations r, price_quote(r.event_id, r.seat_indexes, ${code}) q
     where r.id = ${holdId} and r.user_id = ${user.id}`;
  const q = rows[0];
  if (!q) return null;
  const n = (k: string) => Number(q[k]);
  return { seats: n("seats_paise"), fees: n("fees_paise"), tax: n("tax_paise"), discount: n("discount_paise"), promoOk: q.promo_ok, total: n("seats_paise") + n("fees_paise") + n("tax_paise") - n("discount_paise") };
}

/**
 * Turns the hold into a booking without a payment. Allowed only while online payment is
 * switched off, or when an offer brings the total below the ₹1 a payment needs.
 */
export async function confirmBooking(holdId: string, promo: string | null): Promise<{ error: string } | never> {
  const user = await currentUser();
  if (!user) return { error: MESSAGES.AUTH_REQUIRED };
  if (!uuid.safeParse(holdId).success) return { error: MESSAGES.HOLD_NOT_FOUND };
  if (paymentsEnabled()) {
    const q = await quoteHold(holdId, promo);
    if (!q || q.total >= 100) return { error: MESSAGES.PAYMENT_REQUIRED };
  }
  let ref: string;
  try {
    const rows = await sql`select confirm_booking(${user.id}::uuid, ${holdId}::uuid, ${cleanPromo(promo)}) as ref`;
    ref = rows[0].ref;
  } catch (err) {
    return { error: friendly(err).error };
  }
  forget("seats:", "event:");
  after(() => sendBookingConfirmation(ref));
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
  forget("seats:", "event:");
  await refundCancelledBooking(ref, false);
  after(() => sendCancellation(ref));
  revalidatePath(`/bookings/${ref}`);
  return { ok: true };
}

export type PaymentStart =
  | { ok: true; keyId: string; orderId: string; amount: number; expiresAt: string; name: string; description: string; prefill: { name: string; email: string }; testMode: boolean }
  | { ok: false; error: string };

/** Opens a Razorpay order for the hold's price, as the database computes it. */
export async function startPayment(holdId: string, promo: string | null): Promise<PaymentStart> {
  const user = await currentUser();
  if (!user) return { ok: false, error: MESSAGES.AUTH_REQUIRED };
  if (!paymentsEnabled()) return { ok: false, error: "Online payment is not switched on." };
  if (!uuid.safeParse(holdId).success) return { ok: false, error: MESSAGES.HOLD_NOT_FOUND };
  if (!(await hit(`pay:${user.id}`, 10, 10 * 60_000))) return { ok: false, error: MESSAGES.RATE_LIMITED };
  const code = cleanPromo(promo);
  let amount: number;
  let title: string;
  let expiresAt: string;
  try {
    const rows = await sql`
      select s.amount_paise::int as amount, s.promo_ok, s.expires_at, e.title
        from start_payment(${user.id}::uuid, ${holdId}::uuid, ${code}) s,
             seat_reservations r join events e on e.id = r.event_id
       where r.id = ${holdId}`;
    amount = rows[0].amount;
    title = rows[0].title;
    expiresAt = new Date(rows[0].expires_at).toISOString();
  } catch (err) {
    return { ok: false, ...friendly(err) };
  }
  try {
    const order = await createOrder(amount, `hold_${holdId}`, { hold_id: holdId, user_id: user.id });
    await sql`insert into payments (provider, provider_order_id, amount_paise, status, hold_id, user_id, promo_code)
              values ('razorpay', ${order.id}, ${amount}, 'created', ${holdId}, ${user.id}, ${code})`;
    return {
      ok: true, keyId: razorpayKeyId(), orderId: order.id, amount, expiresAt, name: SITE.name, description: title,
      prefill: { name: user.name, email: user.email }, testMode: isTestMode(),
    };
  } catch (err) {
    console.error("razorpay order failed", err);
    return { ok: false, error: "Payment could not be started. Please try again in a minute." };
  }
}

/** Called by Checkout's success handler. The signature proves Razorpay sent these ids. */
export async function completePayment(orderId: string, paymentId: string, signature: string): Promise<{ error: string } | never> {
  const user = await currentUser();
  if (!user) return { error: MESSAGES.AUTH_REQUIRED };
  if (!isOrderId(orderId) || !isPaymentId(paymentId) || !sameSignature(checkoutSignature(orderId, paymentId), signature)) {
    return { error: MESSAGES.PAYMENT_FAILED };
  }
  const own = await sql`select 1 from payments where provider_order_id = ${orderId} and user_id = ${user.id}`;
  if (!own.length) return { error: MESSAGES.PAYMENT_FAILED };
  let result;
  try {
    result = await settlePayment(orderId, paymentId);
  } catch (err) {
    console.error("settle failed", err);
    return { error: MESSAGES.PAYMENT_NOT_CAPTURED };
  }
  if (!result.ok) return { error: result.refunded ? MESSAGES.PAYMENT_REFUNDED : (MESSAGES[result.code] ?? MESSAGES.PAYMENT_NOT_CAPTURED) };
  const booked = result.ref;
  forget("seats:", "event:");
  after(() => sendBookingConfirmation(booked));
  revalidatePath("/bookings");
  redirect(`/bookings/${booked}?new=1`);
}
