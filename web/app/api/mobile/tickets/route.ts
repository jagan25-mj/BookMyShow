import { ok, withUser } from "@/lib/api";
import { bookingByRef, myBookings } from "@/lib/queries";

export const dynamic = "force-dynamic";

/**
 * Every booking for a show that hasn't finished yet, with its tickets: what the app saves on
 * the phone so tickets open at the gate without a signal.
 */
export async function GET(req: Request) {
  return withUser(req, async (user) => {
    const soon = (await myBookings(user.id)).filter((b) => new Date(b.starts_at).getTime() > Date.now() - 12 * 3600_000).slice(0, 30);
    const full = await Promise.all(soon.map((b) => bookingByRef(b.ref, user.id)));
    return ok({ syncedAt: new Date().toISOString(), bookings: full.filter((b) => b !== null) });
  });
}
