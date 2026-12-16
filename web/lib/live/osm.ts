import { sql } from "@/lib/db";
import { CITIES, type CatalogCity } from "@/lib/catalog/cities";
import { fetchJson, slugify } from "./http";
import { toCinema, type Cinema, type OsmElement } from "./parse";
import { fresh, runOnce } from "./sync-state";

/**
 * Real cinemas around a city, from OpenStreetMap (© OpenStreetMap contributors, ODbL), read
 * through the public Overpass API. Screens come from the `screen` tag where mappers added it;
 * otherwise they are estimated from the kind of cinema and flagged as estimates.
 */
const OVERPASS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];

async function overpass(city: CatalogCity): Promise<OsmElement[]> {
  const r = Math.round(city.radiusKm * 1000);
  const query = `[out:json][timeout:25];nwr["amenity"="cinema"](around:${r},${city.lat},${city.lon});out center tags;`;
  let last: unknown;
  for (const url of OVERPASS) {
    try {
      const res = await fetchJson<{ elements: OsmElement[] }>(url, {
        method: "POST",
        body: new URLSearchParams({ data: query }),
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        timeoutMs: 30_000,
      });
      return res.elements ?? [];
    } catch (err) {
      last = err;
    }
  }
  throw last instanceof Error ? last : new Error("Overpass unavailable");
}

/** Re-reads a city's cinemas from OpenStreetMap at most once a week. */
export async function syncCinemas(slug: string, force = false): Promise<void> {
  const city = CITIES.find((c) => c.slug === slug);
  if (!city) return;
  const key = `cinemas:${slug}`;
  if (!force && (await fresh(key, 7 * 86_400_000, 30 * 60_000))) return;
  await runOnce(key, async () => {
    const cinemas = (await overpass(city)).map(toCinema).filter((c): c is Cinema => !!c);
    // Same place mapped twice (a node and a building): keep one per name.
    const unique = [...new Map(cinemas.map((c) => [c.name.toLowerCase(), c])).values()].slice(0, 60);
    for (const c of unique) {
      const slugBase = `${slugify(c.name)}-${slug}-${c.externalId.replace(/\D/g, "").slice(-6)}`;
      await sql`
        insert into venues (city_slug, name, slug, address, kind, lat, lon, external_id, brand, capacity, screens, screens_known, source,
                            source_url, updated_at)
        values (${slug}, ${c.name}, ${slugBase}, ${c.address}, 'cinema', ${c.lat}, ${c.lon}, ${c.externalId}, ${c.brand}, ${c.capacity},
                ${c.screens}, ${c.screensKnown}, 'osm', ${`https://www.openstreetmap.org/${c.externalId.slice(4)}`}, now())
        on conflict (external_id) do update set name = excluded.name, address = excluded.address, lat = excluded.lat, lon = excluded.lon,
          brand = excluded.brand, capacity = excluded.capacity, screens = excluded.screens, screens_known = excluded.screens_known, updated_at = now()`;
    }
    return `${unique.length} cinemas from OpenStreetMap (${unique.filter((c) => c.screensKnown).length} with a mapped screen count)`;
  });
}
