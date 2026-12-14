import { ok, withUser } from "@/lib/api";
import { releaseHoldFor } from "@/lib/booking-core";

export const dynamic = "force-dynamic";

/** Lets go of a hold so others can book the seats. */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return withUser(req, async (user) => {
    await releaseHoldFor(user, id);
    return ok({ ok: true });
  });
}
