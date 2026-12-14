import { after } from "next/server";
import { settlePayment } from "@/lib/checkout";
import { sendBookingConfirmation } from "@/lib/email";
import { isOrderId, isPaymentId, sameSignature, webhookSignature } from "@/lib/payments";

export const dynamic = "force-dynamic";

/**
 * Razorpay webhook (set it on the dashboard to this URL with the events payment.captured and
 * order.paid). It books seats for buyers who paid but closed the tab before returning.
 */
export async function POST(req: Request) {
  if (!process.env.RAZORPAY_WEBHOOK_SECRET) return new Response("not configured", { status: 404 });
  const raw = await req.text();
  if (raw.length > 100_000 || !sameSignature(webhookSignature(raw), req.headers.get("x-razorpay-signature"))) {
    return new Response("bad signature", { status: 401 });
  }
  let body: { event?: string; payload?: { payment?: { entity?: { id?: unknown; order_id?: unknown } } } };
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("bad body", { status: 400 });
  }
  const p = body.payload?.payment?.entity;
  if ((body.event === "payment.captured" || body.event === "order.paid" || body.event === "payment.authorized") && isOrderId(p?.order_id) && isPaymentId(p?.id)) {
    try {
      const r = await settlePayment(p.order_id, p.id);
      if (!r.ok && r.code === "PAYMENT_NOT_FOUND") return new Response("ignored");
      if (r.ok) after(() => sendBookingConfirmation(r.ref));
    } catch (err) {
      console.error("webhook settle failed", err);
      return new Response("retry", { status: 500 }); // Razorpay retries
    }
  }
  return new Response("ok");
}
