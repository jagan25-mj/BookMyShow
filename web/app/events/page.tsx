import Link from "next/link";
import { EventTile } from "@/components/Cards";
import { refreshSoon } from "@/lib/live/refresh";
import { currentCity, liveEvents, type When } from "@/lib/queries";

export const metadata = { title: "Sports & live events" };
const CATEGORIES = [
  ["cricket", "Cricket"],
  ["football", "Football"],
  ["basketball", "Basketball"],
  ["motorsport", "Motorsport"],
  ["concerts", "Concerts"],
] as const;

const WHEN: [When, string][] = [["today", "Today"], ["weekend", "This weekend"], ["week", "Next 7 days"], ["month", "Next 30 days"]];
const PRICES: [number, string][] = [[50000, "Under ₹500"], [100000, "Under ₹1,000"], [250000, "Under ₹2,500"]];

type Sp = { category?: string; where?: string; when?: string; price?: string };

export default async function Events({ searchParams }: { searchParams: Promise<Sp> }) {
  const sp = await searchParams;
  const category = CATEGORIES.some(([c]) => c === sp.category) ? sp.category : undefined;
  const when = WHEN.find(([w]) => w === sp.when)?.[0];
  const price = PRICES.find(([p]) => String(p) === sp.price)?.[0];
  const city = await currentCity();
  refreshSoon(city.slug);
  const everywhere = sp.where === "all";
  const events = await liveEvents(everywhere ? null : city.slug, category, { when, maxPrice: price });
  const href = (c?: string, all = everywhere, w: string | null = when ?? null, pr: number | null = price ?? null) => {
    const p = new URLSearchParams();
    if (c) p.set("category", c);
    if (all) p.set("where", "all");
    if (w) p.set("when", w);
    if (pr) p.set("price", String(pr));
    const s = p.toString();
    return `/events${s ? `?${s}` : ""}`;
  };
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <p className="eyebrow">{everywhere ? "All cities" : city.name}</p>
      <h1 className="mt-1 font-display text-4xl font-extrabold tracking-tight">Sports &amp; live events</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted">Indian Super League and IPL fixtures for the next two weeks, at real stadiums with their real capacity, plus events organisers list here.</p>
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Link href={href(undefined)} className={`chip ${!category ? "border-brand bg-brand-soft text-brand" : ""}`}>All</Link>
        {CATEGORIES.map(([c, label]) => (
          <Link key={c} href={href(c)} className={`chip ${category === c ? "border-brand bg-brand-soft text-brand" : "hover:border-ink"}`}>{label}</Link>
        ))}
        <span className="mx-2 h-5 w-px bg-line" />
        <Link href={href(category, !everywhere)} className="text-sm font-semibold text-brand hover:underline">
          {everywhere ? `Only ${city.name}` : "Show all cities"}
        </Link>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm" aria-label="Date and price">
        {WHEN.map(([w, label]) => (
          <Link key={w} href={href(category, everywhere, when === w ? null : w)} className={`chip ${when === w ? "border-brand bg-brand-soft text-brand" : "hover:border-ink"}`}>{label}</Link>
        ))}
        <span className="mx-2 h-5 w-px bg-line" />
        {PRICES.map(([p, label]) => (
          <Link key={p} href={href(category, everywhere, when ?? null, price === p ? null : p)} className={`chip ${price === p ? "border-brand bg-brand-soft text-brand" : "hover:border-ink"}`}>{label}</Link>
        ))}
      </div>
      {events.length ? (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((e) => <EventTile key={e.id} event={e} />)}
        </div>
      ) : (
        <div className="mt-10 rounded-2xl border border-dashed border-line p-10 text-center text-muted">
          {when || price ? "Nothing matches those filters." : `No matches or events in ${city.name} in the next two weeks.`} <Link className="font-semibold text-brand" href={href(category, true)}>See every city</Link>.
        </div>
      )}
    </div>
  );
}
