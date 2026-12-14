import { err, isUuid, ok } from "@/lib/api";
import { eventById, eventBySlug, seatMap } from "@/lib/queries";
import { SITE } from "@/lib/site";

/** An event (by id or slug) with its prices and what the 3D seat map needs. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = isUuid(id) ? await eventById(id.toLowerCase()) : /^[a-z0-9-]{1,160}$/.test(id) ? await eventBySlug(id) : null;
  if (!event) return err(404, "NOT_FOUND", "Event not found.");
  const map = await seatMap(event.id);
  return ok(
    {
      event,
      isMovie: !!event.movie_id,
      onSale: event.status === "on_sale" && new Date(event.starts_at) > new Date(),
      seatMap: map ? { seatCount: map.seat_count, engineVenue: map.engine_venue, sectionCategory: map.section_category, url: `${SITE.url}/m/seat-map/${event.id}` } : null,
      shareUrl: event.movie_id ? `${SITE.url}/book/${event.id}` : `${SITE.url}/events/${event.slug}`,
    },
    { cache: "public, max-age=0, s-maxage=10, stale-while-revalidate=60" },
  );
}
