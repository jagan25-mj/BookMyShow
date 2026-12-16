import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { dayLabel, istDate, timeLabel } from "@/lib/format";
import { venue } from "@/lib/queries";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const v = await venue((await params).slug);
  return v ? { title: `${v.name}, ${v.city}`, description: `Shows and seats at ${v.name}, ${v.city}, with a 3D view from every seat.` } : { title: "Venue" };
}

export default async function VenuePage({ params }: { params: Promise<{ slug: string }> }) {
  const v = await venue((await params).slug);
  if (!v) notFound();
  const days = new Map<string, typeof v.events>();
  for (const e of v.events) days.set(istDate(e.starts_at), [...(days.get(istDate(e.starts_at)) ?? []), e]);
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <p className="eyebrow">{v.kind === "cinema" ? "Cinema" : "Stadium"} · {v.city}</p>
      <h1 className="mt-1 font-display text-4xl font-extrabold tracking-tight">{v.name}</h1>
      {v.address && <p className="mt-2 text-muted">{v.address}</p>}
      <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm">
        {v.kind === "stadium" && v.capacity && <li><b>{v.capacity.toLocaleString("en-IN")}</b> seats (published capacity)</li>}
        {v.kind === "cinema" && <li>{v.screens === 1 ? "Single screen" : `${v.screens} screens`}{!v.screens_known && " (estimated)"}</li>}
        {v.lat != null && v.lon != null && (
          <li><a className="text-brand hover:underline" href={`https://www.openstreetmap.org/?mlat=${v.lat}&mlon=${v.lon}#map=17/${v.lat}/${v.lon}`} rel="noopener">Map</a></li>
        )}
        {v.source_url && <li><a className="text-brand hover:underline" href={v.source_url} rel="noopener">Source: {v.source === "osm" ? "OpenStreetMap" : "Wikipedia"}</a></li>}
      </ul>

      {v.screens_list.length > 0 && (
        <section className="mt-8">
          <h2 className="font-display text-xl font-bold">{v.kind === "cinema" ? "Screens" : "Seat map"}</h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {v.screens_list.map((s) => (
              <li key={s.id} className="rounded-xl border border-line bg-card p-4 text-sm">
                <p className="font-semibold">{s.name}</p>
                <p className="text-muted">{s.seat_count.toLocaleString("en-IN")} seats in the 3D map</p>
              </li>
            ))}
          </ul>
          {v.screens_list.some((s) => s.is_approximate) && <p className="mt-2 text-xs text-muted">{v.screens_list.find((s) => s.layout_note)?.layout_note}</p>}
        </section>
      )}

      <section className="mt-10">
        <h2 className="font-display text-xl font-bold">Coming up</h2>
        {!v.events.length ? (
          <p className="mt-3 text-muted">Nothing scheduled here yet.</p>
        ) : (
          [...days].map(([day, list]) => (
            <div key={day} className="mt-5">
              <p className="text-sm font-semibold text-muted">{dayLabel(`${day}T12:00:00+05:30`)}</p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {list.map((e) => (
                  <li key={e.id}>
                    <Link href={e.movie_slug ? `/book/${e.id}` : `/events/${e.slug}`} className="block rounded-xl border border-line bg-card px-3 py-2 text-sm hover:border-brand">
                      <span className="font-semibold">{timeLabel(e.starts_at)}</span> · {e.title}
                      <span className="block text-[11px] text-muted">{e.screen}{e.language ? ` · ${e.language}` : ""}{e.source === "sample" ? " · sample" : ""}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
