import { ok, withUser } from "@/lib/api";
import { myBookings } from "@/lib/queries";

export const dynamic = "force-dynamic";

/** The caller's bookings, upcoming first. */
export async function GET(req: Request) {
  return withUser(req, async (user) => ok({ bookings: await myBookings(user.id) }));
}
