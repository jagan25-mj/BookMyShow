import Link from "next/link";
import { EventTile } from "@/components/Cards";
import { currentCity, liveEvents } from "@/lib/queries";

export const metadata = { title: "Sports & live events" };
const CATEGORIES = [
  ["cricket", "Cricket"],
  ["football", "Football"],
  ["basketball", "Basketball"],
  ["motorsport", "Motorsport"],
  ["concerts", "Concerts"],
] as const;

export default async function Events({ searchParams }: { searchParams: Promise<{ category?: string; where?: string }> }) {
  const sp = await searchParams;
  const category = CATEGORIES.some(([c]) => c === sp.category) ? sp.category : undefined;
  const city = await currentCity();
  const everywhere = sp.where === "all";
  const events = await liveEvents(everywhere ? null : city.slug, category);
  const href = (c?: string, all = everywhere) => {
    const p = new URLSearchParams();
    if (c) p.set("category", c);
    if (all) p.set("where", "all");
    const s = p.toString();
    return `/events${s ? `?${s}` : ""}`;
  };
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <p className="eyebrow">{everywhere ? "All cities" : city.name}</p>
      <h1 className="mt-1 font-display text-4xl font-extrabold tracking-tight">Sports &amp; live events</h1>
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Link href={href()} className={`chip ${!category ? "border-brand bg-brand-soft text-brand" : ""}`}>All</Link>
        {CATEGORIES.map(([c, label]) => (
          <Link key={c} href={href(c)} className={`chip ${category === c ? "border-brand bg-brand-soft text-brand" : "hover:border-ink"}`}>{label}</Link>
        ))}
        <span className="mx-2 h-5 w-px bg-line" />
        <Link href={href(category, !everywhere)} className="text-sm font-semibold text-brand hover:underline">
          {everywhere ? `Only ${city.name}` : "Show all cities"}
        </Link>
      </div>
      {events.length ? (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((e) => <EventTile key={e.id} event={e} />)}
        </div>
      ) : (
        <div className="mt-10 rounded-2xl border border-dashed border-line p-10 text-center text-muted">
          Nothing on in {city.name} yet. <Link className="font-semibold text-brand" href={href(category, true)}>See every city</Link>.
        </div>
      )}
    </div>
  );
}
