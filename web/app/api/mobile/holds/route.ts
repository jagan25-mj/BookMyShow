import { body, err, failure, ok, withUser } from "@/lib/api";
import { holdSeatsFor } from "@/lib/booking-core";

export const dynamic = "force-dynamic";

/** Holds seats for 10 minutes: { eventId, seats: [seat index, …] } → { holdId, expiresAt }. */
export async function POST(req: Request) {
  return withUser(req, async (user) => {
    const b = await body(req);
    if (!b) return err(400, "BAD_INPUT", "Pick some seats first.");
    const r = await holdSeatsFor(user, b.eventId, b.seats);
    return r.ok ? ok({ holdId: r.holdId, expiresAt: r.expiresAt }, { status: 201 }) : failure(r);
  });
}
