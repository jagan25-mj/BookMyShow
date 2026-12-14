import { dbErrorCode, sql } from "@/lib/db";
import { paymentsEnabled } from "@/lib/site";
import { capturePayment, fetchPayment, refundPayment } from "@/lib/payments";

export type Settled = { ok: true; ref: string } | { ok: false; code: string; refunded: boolean };

/**
 * Finishes a payment Razorpay reported, from the browser or from the webhook. Checks the
 * payment with Razorpay itself (never trusts the caller's word for amount or status),
 * captures it if needed, then books the seats. If the seats can no longer be booked (the
 * hold ran out, say), the money goes straight back.
 */
export async function settlePayment(orderId: string, paymentId: string): Promise<Settled> {
  const rows = await sql`select id, amount_paise::int as amount, status, booking_id from payments where provider_order_id = ${orderId}`;
  const pay = rows[0] as { id: string; amount: number; status: string; booking_id: string | null } | undefined;
  if (!pay) return { ok: false, code: "PAYMENT_NOT_FOUND", refunded: false };
  if (pay.booking_id) {
    const b = await sql`select ref from bookings where id = ${pay.booking_id}`;
    return { ok: true, ref: b[0].ref };
  }
  if (pay.status === "refunded" || pay.status === "refund_pending") return { ok: false, code: "PAYMENT_REFUNDED", refunded: true };

  let p = await fetchPayment(paymentId);
  if (p.order_id !== orderId || p.currency !== "INR" || p.amount !== pay.amount) {
    console.error("payment does not match its order", { orderId, paymentId });
    return { ok: false, code: "PAYMENT_MISMATCH", refunded: false };
  }
  if (p.status === "authorized") p = await capturePayment(paymentId, pay.amount);
  if (p.status !== "captured") {
    await sql`update payments set status = ${p.status}, provider_payment_id = ${paymentId}, updated_at = now() where id = ${pay.id} and booking_id is null`;
    return { ok: false, code: "PAYMENT_NOT_CAPTURED", refunded: false };
  }

  try {
    const r = await sql`select finish_payment(${orderId}, ${paymentId}) as ref`;
    return { ok: true, ref: r[0].ref };
  } catch (err) {
    const code = dbErrorCode(err) ?? "UNKNOWN";
    console.error("paid but could not book; refunding", { orderId, code });
    // Claim the refund first so a second caller (webhook vs browser) doesn't refund twice.
    const claimed = await sql`
      update payments set status = 'refund_pending', provider_payment_id = ${paymentId}, updated_at = now()
       where id = ${pay.id} and booking_id is null and status not in ('refund_pending', 'refunded')
       returning id`;
    if (claimed.length) {
      const rf = await refundPayment(paymentId, pay.amount, { reason: code });
      await sql`insert into refunds (payment_id, amount_paise, status, provider_refund_id, reason)
                values (${pay.id}, ${pay.amount}, ${rf.status}, ${rf.id}, ${code})`;
      await sql`update payments set status = 'refunded', updated_at = now() where id = ${pay.id}`;
    }
    return { ok: false, code, refunded: true };
  }
}

/**
 * Refunds a cancelled booking's payment, if it had one. A customer's own cancellation gets
 * the ticket price back (fees are kept, per the refund policy); an admin's gets everything.
 */
export async function refundCancelledBooking(ref: string, full: boolean): Promise<void> {
  if (!paymentsEnabled()) return;
  const rows = await sql`
    select p.id, p.provider_payment_id, p.amount_paise::int as amount, b.id as booking_id,
           greatest(b.seats_paise - b.discount_paise, 0)::int as tickets
      from bookings b join payments p on p.booking_id = b.id
     where b.ref = ${ref} and b.status = 'cancelled' and b.payment = 'paid' and p.status = 'captured'`;
  const row = rows[0];
  if (!row?.provider_payment_id) return;
  const amount = full ? row.amount : Math.min(row.tickets, row.amount);
  const claimed = await sql`update payments set status = 'refund_pending', updated_at = now() where id = ${row.id} and status = 'captured' returning id`;
  if (!claimed.length) return;
  try {
    if (amount > 0) {
      const rf = await refundPayment(row.provider_payment_id, amount, { booking: ref });
      await sql`insert into refunds (payment_id, amount_paise, status, provider_refund_id, reason)
                values (${row.id}, ${amount}, ${rf.status}, ${rf.id}, ${full ? "cancelled_by_admin" : "cancelled_by_customer"})`;
    }
    await sql`update payments set status = 'refunded', updated_at = now() where id = ${row.id}`;
    await sql`update bookings set payment = 'refunded' where id = ${row.booking_id}`;
  } catch (err) {
    // Leave it as refund_pending so an admin can see it and retry.
    console.error("refund failed", { ref, err });
  }
}
