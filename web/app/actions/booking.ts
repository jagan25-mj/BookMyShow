"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { sendBookingConfirmation, sendCancellation } from "@/lib/email";
import { currentUser } from "@/lib/session";
import {
  MESSAGES, cancelBookingFor, completePaymentFor, confirmBookingFor, holdSeatsFor, quoteHoldFor, releaseHoldFor, startPaymentFor,
  type HoldResult, type PaymentStart, type Quote,
} from "@/lib/booking-core";

export type { HoldResult, PaymentStart, Quote };

/** Holds the seats for 10 minutes, all of them or none. The database decides; the page only asks. */
export async function holdSeats(eventId: string, seats: number[]): Promise<HoldResult> {
  const user = await currentUser();
  if (!user) return { ok: false, error: MESSAGES.AUTH_REQUIRED, code: "AUTH_REQUIRED" };
  return holdSeatsFor(user, eventId, seats);
}

export async function releaseHold(holdId: string): Promise<void> {
  const user = await currentUser();
  if (user) await releaseHoldFor(user, holdId);
}

/** Price of a hold, computed by the database from its own prices. */
export async function quoteHold(holdId: string, promo: string | null): Promise<Quote | null> {
  const user = await currentUser();
  return user ? quoteHoldFor(user, holdId, promo) : null;
}

/** Turns the hold into a booking without a payment (payments off, or a total under ₹1). */
export async function confirmBooking(holdId: string, promo: string | null): Promise<{ error: string } | never> {
  const user = await currentUser();
  if (!user) return { error: MESSAGES.AUTH_REQUIRED };
  const r = await confirmBookingFor(user, holdId, promo);
  if (!r.ok) return { error: r.error };
  after(() => sendBookingConfirmation(r.ref));
  revalidatePath("/bookings");
  redirect(`/bookings/${r.ref}?new=1`);
}

export async function cancelBooking(ref: string): Promise<{ error?: string; ok?: boolean }> {
  const user = await currentUser();
  if (!user) return { error: MESSAGES.AUTH_REQUIRED };
  const r = await cancelBookingFor(user, ref);
  if (!r.ok) return { error: r.error };
  after(() => sendCancellation(ref));
  revalidatePath(`/bookings/${ref}`);
  return { ok: true };
}

/** Opens a Razorpay order for the hold's price, as the database computes it. */
export async function startPayment(holdId: string, promo: string | null): Promise<PaymentStart> {
  const user = await currentUser();
  if (!user) return { ok: false, error: MESSAGES.AUTH_REQUIRED, code: "AUTH_REQUIRED" };
  return startPaymentFor(user, holdId, promo);
}

/** Called by Checkout's success handler. The signature proves Razorpay sent these ids. */
export async function completePayment(orderId: string, paymentId: string, signature: string): Promise<{ error: string } | never> {
  const user = await currentUser();
  if (!user) return { error: MESSAGES.AUTH_REQUIRED };
  const r = await completePaymentFor(user, orderId, paymentId, signature);
  if (!r.ok) return { error: r.error };
  after(() => sendBookingConfirmation(r.ref));
  revalidatePath("/bookings");
  redirect(`/bookings/${r.ref}?new=1`);
}
