import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Hero } from "@/components/Cards";
import { ShareButton } from "@/components/ShareButton";
import { dateTimeLabel, rupees } from "@/lib/format";
import { eventBySlug } from "@/lib/queries";

/** The same page for everyone, so it is rendered at most every 30 seconds and can sit on a CDN. */
export const revalidate = 30;
// Its database reads go over fetch without a cache hint; this keeps the page cacheable anyway.
export const dynamic = "force-static";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const e = await eventBySlug((await params).slug);
  if (!e || e.status === "draft") return { title: "Event", robots: { index: false } };
  const description = `${e.tagline ? `${e.tagline}. ` : ""}${e.category} at ${e.venue_name}, ${e.city} on ${dateTimeLabel(e.starts_at)}. Tickets from ${rupees(e.min_price)}. See the view from your seat in 3D before you book.`;
  return {
    title: `${e.title} tickets`,
    description,
    alternates: { canonical: `/events/${e.slug}` },
    openGraph: { type: "website", title: e.title, description, url: `/events/${e.slug}`, images: ["/opengraph-image"] },
    twitter: { card: "summary_large_image", title: e.title, description, images: ["/opengraph-image"] },
  };
}

export default async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  const e = await eventBySlug((await params).slug);
  if (!e || e.movie_id) notFound();
  if (e.status === "draft") notFound(); // Not public until the organizer publishes it.
  const free = e.prices.reduce((n, p) => n + p.free, 0);
  const past = new Date(e.starts_at) < new Date();
  return (
    <>
      <Hero hue={e.hero_hue}>
        <p className="eyebrow text-white/60">{e.category}</p>
        <h1 className="mt-2 max-w-3xl font-display text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">{e.title}</h1>
        {e.tagline && <p className="mt-3 text-lg text-white/80">{e.tagline}</p>}
        <dl className="mt-6 grid max-w-2xl gap-4 text-sm sm:grid-cols-3">
          <div><dt className="text-white/60">When</dt><dd className="font-semibold">{dateTimeLabel(e.starts_at)}</dd></div>
          <div><dt className="text-white/60">Where</dt><dd className="font-semibold">{e.venue_name}, {e.city}</dd></div>
          <div><dt className="text-white/60">Seats left</dt><dd className="font-semibold">{free.toLocaleString("en-IN")} of {e.seat_count.toLocaleString("en-IN")}</dd></div>
        </dl>
        <div className="mt-8 flex flex-wrap gap-2">
          {e.status === "on_sale" && !past && free > 0 ? (
            <Link href={`/book/${e.id}`} className="btn bg-flare px-7 py-3 text-base text-ink hover:bg-white" data-testid="book-now">
              Pick seats in 3D
            </Link>
          ) : (
            <span className="btn cursor-default bg-white/15 text-white">{e.status === "cancelled" ? "Cancelled" : "Sold out"}</span>
          )}
          <ShareButton title={e.title} text={`${e.title} · ${dateTimeLabel(e.starts_at)}`} className="btn border border-white/30 text-white hover:border-white" />
          <a href={`/api/events/${e.id}/calendar`} className="btn border border-white/30 text-white hover:border-white">Add to calendar</a>
        </div>
      </Hero>
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 md:grid-cols-[1fr_340px]">
        <section>
          <h2 className="font-display text-2xl font-bold">About</h2>
          <p className="mt-3 max-w-2xl text-muted">{e.description ?? "Details to follow."}</p>
          {e.source === "fixture" && (
            <p className="mt-4 max-w-2xl rounded-xl bg-brand-soft px-4 py-3 text-sm">
              A real {e.competition ?? "league"} fixture. The date and kick-off come from TheSportsDB and can change; ticket prices are Grandstand&apos;s.
            </p>
          )}
          {e.is_approximate && e.layout_note && <p className="mt-3 max-w-2xl text-xs text-muted">Seat map: {e.layout_note}</p>}
          <ul className="mt-6 space-y-2 text-sm">
            <li><b>Duration:</b> about {Math.round(e.duration_min / 30) / 2} hours</li>
            {e.age_limit && <li><b>Age:</b> {e.age_limit}+</li>}
            <li><b>Venue:</b> <Link className="text-brand hover:underline" href={`/venues/${e.venue_slug}`}>{e.venue_name}</Link>{e.address ? `, ${e.address}` : ""}</li>
            {e.capacity_published && <li><b>Capacity:</b> {e.capacity_published.toLocaleString("en-IN")} seats (published figure); the 3D map has {e.seat_count.toLocaleString("en-IN")}</li>}
            <li><b>Up to</b> {e.max_per_order} tickets per booking</li>
          </ul>
        </section>
        <aside className="rounded-2xl border border-line bg-card p-5" aria-labelledby="prices">
          <h2 id="prices" className="font-display text-lg font-bold">Ticket prices</h2>
          <ul className="mt-3 divide-y divide-line">
            {e.prices.map((p) => (
              <li key={p.price_category} className="flex items-center justify-between py-3 text-sm">
                <span>
                  <span className="font-semibold">{p.label}</span>
                  <span className="block text-xs text-muted">{p.free ? `${p.free.toLocaleString("en-IN")} left` : "Sold out"}</span>
                </span>
                <span className="font-semibold">{rupees(p.price_paise)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">Plus a convenience fee per ticket and GST on the fee, shown before you confirm.</p>
        </aside>
      </div>
    </>
  );
}
