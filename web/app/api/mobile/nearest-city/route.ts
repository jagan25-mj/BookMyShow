import { err, ok } from "@/lib/api";
import { nearestCity } from "@/lib/catalog/cities";
import { syncCatalog } from "@/lib/live/catalog";

/** The Grandstand city nearest a position: ?lat=&lon= (the phone's location, not stored). */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const lat = Number(q.get("lat"));
  const lon = Number(q.get("lon"));
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return err(400, "BAD_POSITION", "Send lat and lon.");
  await syncCatalog();
  const { city, km } = nearestCity(lat, lon);
  return ok({ city: { slug: city.slug, name: city.name }, km: Math.round(km) }, { cache: "private, max-age=600" });
}
