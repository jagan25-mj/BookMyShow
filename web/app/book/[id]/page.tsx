import { notFound } from "next/navigation";
import { BookingClient } from "@/components/BookingClient";
import { dateTimeLabel } from "@/lib/format";
import { eventById, seatMap, seatState } from "@/lib/queries";
import { requireUser } from "@/lib/session";
import { paymentsEnabled } from "@/lib/site";

export const metadata = { title: "Pick your seats" };

export default async function BookPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/book/${id}`);
  const [event, map] = await Promise.all([eventById(id), seatMap(id)]);
  if (!event || !map) notFound();
  const state = await seatState(id, user.id);
  const isMovie = !!event.movie_id;
  return (
    <div className="mx-auto max-w-[1400px] px-3 py-4 sm:px-5">
      <link rel="stylesheet" href="/engine/viewer.css" precedence="default" />
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 px-1">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">{event.title}</h1>
          <p className="text-sm text-muted">
            {isMovie ? `${event.format ?? "2D"} · ${event.language} · ` : ""}
            {event.venue_name}{isMovie ? `, ${event.stadium_name}` : ""} · {dateTimeLabel(event.starts_at)}
          </p>
        </div>
        {!paymentsEnabled() && <p className="rounded-full bg-flare/20 px-3 py-1 text-xs font-semibold text-ink">Preview: no payment is taken</p>}
      </div>
      {event.is_approximate && event.layout_note && <p className="mb-2 px-1 text-xs text-muted" data-testid="layout-note">{event.layout_note}</p>}
      <BookingClient
        eventId={event.id}
        stadiumUrl={`/engine/data/venues/${map.engine_venue}/stadium.json`}
        seatCount={map.seat_count}
        sectionCategory={map.section_category}
        prices={event.prices.map((p) => ({ id: p.price_category, label: p.label, price: p.price_paise, fee: p.fee_paise }))}
        maxSelect={event.max_per_order}
        initial={state}
        onSale={event.status === "on_sale" && new Date(event.starts_at) > new Date()}
        isMovie={isMovie}
        venueName={isMovie ? `${event.venue_name} · ${event.stadium_name}` : event.venue_name}
        payments={paymentsEnabled()}
      />
    </div>
  );
}
