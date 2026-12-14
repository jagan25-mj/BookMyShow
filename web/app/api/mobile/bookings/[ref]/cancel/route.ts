import { after } from "next/server";
import { failure, ok, withUser } from "@/lib/api";
import { cancelBookingFor } from "@/lib/booking-core";
import { sendCancellation } from "@/lib/email";

export const dynamic = "force-dynamic";

/** Cancels the caller's booking (up to 24 hours before the start); any payment is refunded. */
export async function POST(req: Request, { params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  return withUser(req, async (user) => {
    const r = await cancelBookingFor(user, ref);
    if (!r.ok) return failure(r);
    after(() => sendCancellation(ref));
    return ok({ ok: true });
  });
}
