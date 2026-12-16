import { sql } from "@/lib/db";
import { forget } from "@/lib/memo";
import { CITIES } from "@/lib/catalog/cities";
import { STADIUMS, engineVenueFor } from "@/lib/catalog/stadiums";
import { fresh, runOnce } from "./sync-state";

/** Bump when the catalog files change, so every server writes the new rows once. */
export const CATALOG_VERSION = "2026-12-16";

/**
 * Writes the city list (with coordinates) and the real stadiums (with published capacities)
 * into the database. Cheap and idempotent; runs once per catalog version.
 */
let done = false;
export async function syncCatalog(): Promise<void> {
  if (done) return;
  const key = `catalog:${CATALOG_VERSION}`;
  if (await fresh(key, 365 * 86_400_000, 60_000)) {
    done = true;
    return;
  }
  await runOnce(key, async () => {
    await sql`
      insert into cities (slug, name, state, is_popular, lat, lon, radius_km)
      select * from unnest(${CITIES.map((c) => c.slug)}::text[], ${CITIES.map((c) => c.name)}::text[], ${CITIES.map((c) => c.state)}::text[],
                           ${CITIES.map((c) => !!c.popular)}::boolean[], ${CITIES.map((c) => c.lat)}::float8[], ${CITIES.map((c) => c.lon)}::float8[],
                           ${CITIES.map((c) => c.radiusKm)}::int[])
      on conflict (slug) do update set name = excluded.name, state = excluded.state, is_popular = excluded.is_popular,
                                       lat = excluded.lat, lon = excluded.lon, radius_km = excluded.radius_km`;
    await sql`
      insert into venues (city_slug, name, slug, address, kind, external_id, capacity, source, source_url, updated_at)
      select city, name, slug, area, 'stadium', 'catalog:' || slug, capacity, 'catalog', src, now()
        from unnest(${STADIUMS.map((s) => s.city)}::text[], ${STADIUMS.map((s) => s.name)}::text[], ${STADIUMS.map((s) => s.slug)}::text[],
                    ${STADIUMS.map((s) => s.area)}::text[], ${STADIUMS.map((s) => s.capacity)}::int[], ${STADIUMS.map((s) => s.source)}::text[])
             as t(city, name, slug, area, capacity, src)
      on conflict (external_id) do update set name = excluded.name, address = excluded.address, capacity = excluded.capacity,
                                              source_url = excluded.source_url, updated_at = now()`;
    forget("cities", "venues:");
    done = true;
    return `${CITIES.length} cities, ${STADIUMS.length} stadiums`;
  });
}

/** The engine model and sport for a catalog stadium venue (by venue slug). */
export function catalogStadium(slug: string) {
  const s = STADIUMS.find((x) => x.slug === slug);
  return s ? { ...s, engineVenue: engineVenueFor(s) } : null;
}

const building = new Map<string, Promise<string>>();

/**
 * The seat map of a real stadium, built from its 3D model the first time an event is scheduled
 * there (a full bowl is tens of thousands of rows, so unused stadiums don't get one).
 */
export async function stadiumSeatMap(venueId: string): Promise<string> {
  const existing = (await sql`select id from stadiums where venue_id = ${venueId} and engine_venue like 'real-%' order by created_at limit 1`)[0];
  if (existing) return existing.id as string;
  const busy = building.get(venueId);
  if (busy) return busy;
  const job = (async () => {
    const v = (await sql`select slug, name from venues where id = ${venueId} and source = 'catalog'`)[0];
    const cat = v && catalogStadium(v.slug);
    if (!cat) throw new Error(`venue ${venueId} is not a catalog stadium`);
    const { createSeatMap } = await import("./seatmaps");
    return createSeatMap({
      venueId,
      engineVenue: cat.engineVenue,
      name: cat.name,
      sport: cat.sport,
      capacityPublished: cat.capacity,
      layoutNote: `Seat count matches the published capacity of ${cat.capacity.toLocaleString("en-IN")}; stand shapes and block names are approximate.`,
    });
  })().finally(() => building.delete(venueId));
  building.set(venueId, job);
  return job;
}
