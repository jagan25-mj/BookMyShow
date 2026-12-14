import { err, ok } from "@/lib/api";
import { DEFAULT_CITY, movie, showtimes } from "@/lib/queries";

/** A film and its upcoming shows in a city (?city=). */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return err(404, "NOT_FOUND", "Film not found.");
  const m = await movie(slug);
  if (!m) return err(404, "NOT_FOUND", "Film not found.");
  const city = new URL(req.url).searchParams.get("city") ?? DEFAULT_CITY;
  const shows = /^[a-z0-9-]{1,60}$/.test(city) ? await showtimes(m.id, city) : [];
  return ok({ movie: m, showtimes: shows }, { cache: "public, max-age=0, s-maxage=10, stale-while-revalidate=60" });
}
