import { body, failure, ok, withUser } from "@/lib/api";
import { startPaymentFor } from "@/lib/booking-core";
import { SITE } from "@/lib/site";

export const dynamic = "force-dynamic";

/**
 * Opens a Razorpay order for the hold. The app shows Checkout from `checkoutUrl` in a web view
 * and sends what Checkout returns to /api/mobile/payments/complete.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return withUser(req, async (user) => {
    const b = (await body(req)) ?? {};
    const r = await startPaymentFor(user, id, b.promo);
    if (!r.ok) return failure(r);
    const q = new URLSearchParams({
      key: r.keyId, order: r.orderId, amount: String(r.amount), name: r.name, description: r.description,
      prefill_name: r.prefill.name, prefill_email: r.prefill.email,
    });
    return ok({ ...r, checkoutUrl: `${SITE.url}/m/pay?${q}` }, { status: 201 });
  });
}
