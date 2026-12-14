import { after } from "next/server";
import { body, err, failure, ok, withUser } from "@/lib/api";
import { completePaymentFor } from "@/lib/booking-core";
import { sendBookingConfirmation } from "@/lib/email";

export const dynamic = "force-dynamic";

/** What Razorpay Checkout returned: { orderId, paymentId, signature } → { ref }. */
export async function POST(req: Request) {
  return withUser(req, async (user) => {
    const b = await body(req);
    if (!b) return err(400, "BAD_INPUT", "Missing payment details.");
    const r = await completePaymentFor(user, b.orderId, b.paymentId, b.signature);
    if (!r.ok) return failure(r);
    after(() => sendBookingConfirmation(r.ref));
    return ok({ ref: r.ref }, { status: 201 });
  });
}
