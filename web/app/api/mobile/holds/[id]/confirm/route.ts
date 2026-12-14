import { after } from "next/server";
import { body, failure, ok, withUser } from "@/lib/api";
import { confirmBookingFor } from "@/lib/booking-core";
import { sendBookingConfirmation } from "@/lib/email";

export const dynamic = "force-dynamic";

/** Books a hold without payment (only while payment is off, or when an offer makes it free). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return withUser(req, async (user) => {
    const b = (await body(req)) ?? {};
    const r = await confirmBookingFor(user, id, b.promo);
    if (!r.ok) return failure(r);
    after(() => sendBookingConfirmation(r.ref));
    return ok({ ref: r.ref }, { status: 201 });
  });
}
