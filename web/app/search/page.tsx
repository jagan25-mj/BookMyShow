import type { Metadata } from "next";
import Link from "next/link";
import { EventTile, MovieTile } from "@/components/Cards";
import { search } from "@/lib/queries";

export const metadata: Metadata = { title: "Search", robots: { index: false } };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const raw = (await searchParams).q;
  const q = (typeof raw === "string" ? raw : "").trim().slice(0, 60);
  const r = q.length >= 2 ? await search(q) : null;
  const none = r && !r.movies.length && !r.events.length && !r.venues.length;
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <h1 className="font-display text-4xl font-extrabold tracking-tight">Search</h1>
      <form action="/search" role="search" className="mt-5 flex max-w-xl gap-2">
        <label htmlFor="q" className="sr-only">Search films, matches, concerts or venues</label>
        <input id="q" name="q" defaultValue={q} autoFocus placeholder="Films, matches, concerts, venues…" className="field" />
        <button className="btn-primary px-6">Search</button>
      </form>
      {q && q.length < 2 && <p className="mt-6 text-muted">Type at least two letters.</p>}
      {none && <p className="mt-8 rounded-2xl border border-dashed border-line p-8 text-center text-muted">Nothing matches “{q}”. Try a film title, a team, a sport or a city.</p>}
      {!!r?.movies.length && (
        <section className="mt-10">
          <h2 className="font-display text-2xl font-bold">Movies</h2>
          <div className="mt-4 grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">{r.movies.map((m) => <MovieTile key={m.id} movie={m} />)}</div>
        </section>
      )}
      {!!r?.events.length && (
        <section className="mt-10">
          <h2 className="font-display text-2xl font-bold">Sports &amp; live</h2>
          <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{r.events.map((e) => <EventTile key={e.id} event={e} />)}</div>
        </section>
      )}
      {!!r?.venues.length && (
        <section className="mt-10">
          <h2 className="font-display text-2xl font-bold">Venues</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {r.venues.map((v) => (
              <li key={v.slug} className="rounded-2xl border border-line bg-card p-4">
                <p className="font-semibold">{v.name}</p>
                <p className="text-sm text-muted">{v.address ? `${v.address}, ` : ""}{v.city}</p>
                <Link href={`/search?q=${encodeURIComponent(v.name)}`} className="mt-2 inline-block text-sm font-semibold text-brand hover:underline">What&apos;s on here →</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
