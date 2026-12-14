import { ok } from "@/lib/api";
import { search } from "@/lib/queries";

/** Search across films, live events and venues (?q=, 2 to 60 characters). */
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 60);
  if (q.length < 2) return ok({ movies: [], events: [], venues: [] });
  return ok(await search(q), { cache: "public, max-age=0, s-maxage=30, stale-while-revalidate=120" });
}
