import { publicSeatState } from "@/lib/queries";

/**
 * Live seat statuses for the 3D map: every seat that isn't free. The same answer for everyone
 * (the page already knows its own hold), so a CDN in front may cache it for a second.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return Response.json({ error: "Not found" }, { status: 404 });
  const state = await publicSeatState(id.toLowerCase());
  return Response.json(state, { headers: { "Cache-Control": "public, max-age=0, s-maxage=1, stale-while-revalidate=5" } });
}
