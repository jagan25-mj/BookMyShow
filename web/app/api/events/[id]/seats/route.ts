import { auth } from "@/lib/auth/server";
import { seatState } from "@/lib/queries";

/** Live seat statuses for the 3D map: every seat that isn't free, plus the caller's own hold. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return Response.json({ error: "Not found" }, { status: 404 });
  const { data: session } = await auth.getSession();
  const state = await seatState(id, session?.user?.id ?? null);
  return Response.json(state, { headers: { "Cache-Control": "no-store" } });
}
