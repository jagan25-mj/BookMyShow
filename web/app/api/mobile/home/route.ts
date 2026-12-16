import { ok } from "@/lib/api";
import { cityLoading, refreshSoon } from "@/lib/live/refresh";
import { DEFAULT_CITY, cities, liveEvents, moviesNowShowing, type When } from "@/lib/queries";

/**
 * The home screen in one call: cities, films now showing and live events in a city.
 * Filters: ?city=&category=&when=today|weekend|week|month&maxPrice=<paise>&language=&genre=
 * The same answer for everyone, so shared caches may keep it for a few seconds.
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const all = await cities();
  const city = all.find((c) => c.slug === q.get("city")) ?? all.find((c) => c.slug === DEFAULT_CITY) ?? all[0];
  refreshSoon(city.slug);
  const whenRaw = q.get("when");
  const when = (["today", "weekend", "week", "month"] as const).find((w) => w === whenRaw) as When | undefined;
  const maxPrice = Number(q.get("maxPrice"));
  const category = /^[a-z0-9-]{2,40}$/.test(q.get("category") ?? "") ? q.get("category")! : undefined;
  const short = (v: string | null) => (v && v.length <= 40 ? v : undefined);
  const [movies, events] = await Promise.all([
    category && category !== "movies" ? Promise.resolve([]) : moviesNowShowing(city.slug, { language: short(q.get("language")), genre: short(q.get("genre")) }),
    category === "movies" ? Promise.resolve([]) : liveEvents(city.slug, category, { when, maxPrice: Number.isFinite(maxPrice) && maxPrice > 0 ? Math.floor(maxPrice) : undefined }),
  ]);
  return ok(
    { city, cities: all.map((c) => ({ slug: c.slug, name: c.name })), movies, events, loading: cityLoading(city.slug) },
    { cache: "public, max-age=0, s-maxage=10, stale-while-revalidate=60" },
  );
}
