import { isUuid, ok, err } from "@/lib/api";
import { bearerUser } from "@/lib/session";
import { publicSeatState, seatState } from "@/lib/queries";

export const dynamic = "force-dynamic";

/**
 * Seats that aren't free. Signed in, the caller's own active hold comes back as `mine` and its
 * seats are left out of `held`; signed out, it's the same public answer the website polls.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return err(404, "NOT_FOUND", "Event not found.");
  const user = await bearerUser(req).catch(() => null);
  if (!user) return ok({ ...(await publicSeatState(id.toLowerCase())), mine: null });
  return ok(await seatState(id.toLowerCase(), user.id));
}
