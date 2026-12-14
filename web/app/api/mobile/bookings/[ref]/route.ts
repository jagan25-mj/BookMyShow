import { err, ok, withUser } from "@/lib/api";
import { bookingRef } from "@/lib/booking-core";
import { bookingByRef } from "@/lib/queries";

export const dynamic = "force-dynamic";

/** One of the caller's bookings, with every ticket's code (the app draws the QR codes itself). */
export async function GET(req: Request, { params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  return withUser(req, async (user) => {
    const b = bookingRef.safeParse(ref).success ? await bookingByRef(ref, user.id) : null;
    if (!b) return err(404, "BOOKING_NOT_FOUND", "Booking not found.");
    const cancellable = b.status === "confirmed" && new Date(b.starts_at).getTime() - Date.now() > 24 * 3600 * 1000;
    return ok({ booking: { ...b, cancellable } });
  });
}
