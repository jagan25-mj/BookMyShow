import Link from "next/link";
import { LocateMe } from "@/components/LocateMe";
import { cityLoading, refreshSoon } from "@/lib/live/refresh";
import { currentCity, venuesIn } from "@/lib/queries";

export const metadata = { title: "Cinemas and stadiums" };

export default async function Venues() {
  const city = await currentCity();
  refreshSoon(city.slug);
  const venues = await venuesIn(city.slug);
  const cinemas = venues.filter((v) => v.kind === "cinema");
  const stadiums = venues.filter((v) => v.kind === "stadium");
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <p className="eyebrow flex flex-wrap items-center gap-4">
        <span>{city.name}</span>
        <LocateMe className="normal-case tracking-normal text-brand" />
      </p>
      <h1 className="mt-1 font-display text-4xl font-extrabold tracking-tight">Cinemas &amp; stadiums</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted">
        Real places: cinemas mapped on OpenStreetMap, and stadiums with their published capacity. Each one opens as a 3D seat map when you book.
      </p>

      <h2 className="mt-10 font-display text-2xl font-bold">Stadiums</h2>
      {stadiums.length ? (
        <ul className="mt-4 grid gap-4 sm:grid-cols-2">
          {stadiums.map((v) => (
            <li key={v.id}>
              <Link href={`/venues/${v.slug}`} className="block rounded-2xl border border-line bg-card p-5 transition hover:border-brand" data-testid="stadium">
                <p className="font-semibold">{v.name}</p>
                <p className="text-sm text-muted">{v.address}</p>
                <p className="mt-2 text-sm">
                  <b>{v.capacity?.toLocaleString("en-IN")}</b> seats · {v.upcoming ? `${v.upcoming} upcoming` : "no matches listed yet"}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-muted">No stadium in {city.name} is in Grandstand&apos;s list yet.</p>
      )}

      <h2 className="mt-10 font-display text-2xl font-bold">Cinemas</h2>
      {cinemas.length ? (
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cinemas.map((v) => (
            <li key={v.id}>
              <Link href={`/venues/${v.slug}`} className="block h-full rounded-2xl border border-line bg-card p-5 transition hover:border-brand" data-testid="cinema">
                <p className="font-semibold">{v.name}</p>
                {v.address && <p className="text-sm text-muted">{v.address}</p>}
                <p className="mt-2 text-sm">
                  {v.screens === 1 ? "Single screen" : `${v.screens} screens`}
                  {!v.screens_known && <span className="text-muted"> (estimated)</span>} · {v.upcoming} shows coming up
                </p>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 rounded-2xl border border-dashed border-line p-8 text-center text-muted">
          {cityLoading(city.slug) ? `Finding cinemas in ${city.name}. Refresh in a minute.` : `No cinemas found in ${city.name} yet.`}
        </p>
      )}
      <p className="mt-8 text-xs text-muted">
        Cinema data © OpenStreetMap contributors (ODbL). Screen counts come from the map where mappers added them, and are estimated otherwise.
      </p>
    </div>
  );
}
