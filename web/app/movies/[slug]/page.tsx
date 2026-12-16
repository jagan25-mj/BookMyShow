import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Hero, Poster } from "@/components/Cards";
import { ShareButton } from "@/components/ShareButton";
import { dayLabel, istDate, rupees, runtime, timeLabel } from "@/lib/format";
import { currentCity, movie, showtimes } from "@/lib/queries";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const m = await movie((await params).slug);
  if (!m) return { title: "Movie" };
  const description = (m.synopsis ?? `Book ${m.title} tickets and pick your seat in a 3D view of the hall.`).slice(0, 200);
  return {
    title: `${m.title} tickets and showtimes`,
    description,
    alternates: { canonical: `/movies/${m.slug}` },
    openGraph: { type: "video.movie", title: m.title, description, url: `/movies/${m.slug}`, images: ["/opengraph-image"] },
    twitter: { card: "summary_large_image", title: m.title, description, images: ["/opengraph-image"] },
  };
}

export default async function MoviePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ date?: string }> }) {
  const m = await movie((await params).slug);
  if (!m) notFound();
  const city = await currentCity();
  const shows = await showtimes(m.id, city.slug);
  const days = [...new Set(shows.map((s) => istDate(s.starts_at)))];
  const day = days.includes((await searchParams).date ?? "") ? (await searchParams).date! : days[0];
  const today = shows.filter((s) => istDate(s.starts_at) === day);
  const byVenue = new Map<string, typeof today>();
  for (const s of today) byVenue.set(s.venue_name, [...(byVenue.get(s.venue_name) ?? []), s]);

  return (
    <>
      <Hero hue={m.poster_hue} image={m.backdrop_url ?? undefined}>
        <div className="grid items-center gap-8 md:grid-cols-[260px_1fr]">
          <div className="mx-auto w-52 md:w-full">
            <Poster movie={m} size="lg" />
          </div>
          <div>
            <h1 className="font-display text-4xl font-extrabold tracking-tight sm:text-5xl">{m.title}</h1>
            <ShareButton title={m.title} text={`${m.title}: tickets and showtimes`} className="mt-3 text-sm font-semibold text-white/80 underline hover:text-white" />
            {m.rating_x10 != null && (
              <p className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2">
                <span className="text-xl text-flare">★</span>
                <span className="text-lg font-bold">{(m.rating_x10 / 10).toFixed(1)}/10</span>
                <span className="text-sm text-white/70">audience score</span>
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-2 text-sm">
              {m.formats.map((f) => <span key={f} className="rounded-md bg-white px-2 py-0.5 font-semibold text-ink">{f}</span>)}
              {m.languages.map((l) => <span key={l} className="rounded-md bg-white/15 px-2 py-0.5">{l}</span>)}
            </div>
            <p className="mt-4 text-white/80">
              {runtime(m.runtime_min)} · {m.genres.join(", ")} · {m.certificate} · Released {dayLabel(m.release_date)}
            </p>
            {m.synopsis && <p className="mt-4 max-w-2xl text-white/80">{m.synopsis}</p>}
            {m.source === "tmdb" && <p className="mt-4 text-xs text-white/50">Film details and images: TMDB.</p>}
            {m.source === "wikipedia" && <p className="mt-4 text-xs text-white/50">Film details: Wikipedia&apos;s 2026 release lists.</p>}
          </div>
        </div>
      </Hero>

      <section className="mx-auto max-w-6xl px-5 py-10" aria-labelledby="shows">
        <h2 id="shows" className="font-display text-2xl font-bold">Showtimes in {city.name}</h2>
        {!shows.length ? (
          <p className="mt-6 rounded-2xl border border-dashed border-line p-8 text-center text-muted">No upcoming shows in {city.name}. Try another city from the menu at the top.</p>
        ) : (
          <>
            <div className="mt-5 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Date">
              {days.map((d) => (
                <Link key={d} href={`?date=${d}`} role="tab" aria-selected={d === day} scroll={false}
                  className={`shrink-0 rounded-xl border px-4 py-2 text-center text-sm ${d === day ? "border-brand bg-brand text-white" : "border-line bg-card hover:border-ink"}`}>
                  {dayLabel(`${d}T12:00:00+05:30`)}
                </Link>
              ))}
            </div>
            <div className="mt-6 space-y-4">
              {[...byVenue].map(([venue, list]) => (
                <div key={venue} className="rounded-2xl border border-line bg-card p-5" data-testid="venue-shows">
                  <Link href={`/venues/${list[0].venue_slug}`} className="font-semibold hover:text-brand">{venue}</Link>
                  <p className="text-sm text-muted">{list[0].address}</p>
                  <div className="mt-4 flex flex-wrap gap-3">
                    {list.map((s) => {
                      const few = s.free > 0 && s.free < s.total * 0.2;
                      return (
                        <Link key={s.id} href={`/book/${s.id}`} data-testid="showtime"
                          className={`rounded-xl border px-4 py-2 text-center transition hover:border-brand hover:bg-brand-soft ${s.free === 0 ? "pointer-events-none border-line text-muted line-through" : few ? "border-flare" : "border-ok/50"}`}>
                          <span className="block text-sm font-semibold">{timeLabel(s.starts_at)}</span>
                          <span className="block text-[11px] text-muted">{s.format} · {s.language}</span>
                          <span className="block text-[11px] text-muted">from {rupees(s.min_price)}</span>
                          {s.source === "sample" && <span className="block text-[10px] uppercase tracking-wide text-muted">sample</span>}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-muted">Green: plenty of seats. Amber: filling fast. Each show opens the 3D seat map.</p>
            {today.some((s) => s.source === "sample") && (
              <p className="mt-2 max-w-3xl text-xs text-muted">
                The cinemas are real (from OpenStreetMap). Showtimes marked &ldquo;sample&rdquo; are a typical schedule until the cinema adds its own on Grandstand, and hall layouts are typical for each screen&apos;s size.
              </p>
            )}
          </>
        )}
      </section>
    </>
  );
}
