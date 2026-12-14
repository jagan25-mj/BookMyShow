import { err, ok, withUser } from "@/lib/api";
import { quoteHoldFor } from "@/lib/booking-core";

export const dynamic = "force-dynamic";

/** The hold's price, from the database's own prices (?promo= to try an offer code). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return withUser(req, async (user) => {
    const q = await quoteHoldFor(user, id, new URL(req.url).searchParams.get("promo"));
    return q ? ok(q) : err(404, "HOLD_NOT_FOUND", "That hold isn't yours or no longer exists.");
  });
}
