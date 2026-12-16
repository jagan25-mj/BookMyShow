import Link from "next/link";
import { EventStatusButtons } from "@/components/manage/EventStatusButtons";
import { sql } from "@/lib/db";
import { dateTimeLabel, rupees } from "@/lib/format";
import { organizersFor } from "@/lib/organizers";
import { requireRole } from "@/lib/session";

export const metadata = { title: "Organizer dashboard" };

export default async function Organizer({ searchParams }: { searchParams: Promise<{ created?: string }> }) {
  const user = await requireRole("/organizer", "organizer", "admin");
  const orgs = await organizersFor(user);
  const ids = orgs.map((o) => o.id);
  const events = (await sql`
    select e.id, e.slug, e.title, e.starts_at, e.status, e.category_slug, e.movie_id is not null as is_show, v.name as venue, s.seat_count,
           (select count(*) from event_seat_inventory i where i.event_id = e.id and i.status = 'booked')::int as sold,
           (select count(*) from event_seat_inventory i where i.event_id = e.id and i.status = 'held')::int as held,
           (select coalesce(sum(b.total_paise), 0) from bookings b where b.event_id = e.id and b.status = 'confirmed')::bigint as gross,
           (select count(*) from tickets t where t.event_id = e.id and t.checked_in_at is not null)::int as checked_in
      from events e join stadiums s on s.id = e.stadium_id join venues v on v.id = s.venue_id
     where e.organizer_id = any(${ids}::uuid[]) and e.starts_at > now() - interval '2 days'
     order by e.movie_id is not null, e.starts_at
     limit 60`) as Array<{ id: string; slug: string; title: string; starts_at: string; status: string; is_show: boolean; venue: string; seat_count: number; sold: number; held: number; gross: number; checked_in: number }>;
  const totals = events.reduce((t, e) => ({ sold: t.sold + e.sold, gross: t.gross + Number(e.gross) }), { sold: 0, gross: 0 });
  const created = (await searchParams).created;
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{orgs.map((o) => o.name).join(" · ") || "No organizer yet"}</p>
          <h1 className="mt-1 font-display text-4xl font-extrabold tracking-tight">Organizer dashboard</h1>
        </div>
        <div className="flex gap-2">
          <Link href="/organizer/check-in" className="btn-ghost">Scan tickets</Link>
          <Link href="/organizer/cinemas" className="btn-ghost">Your cinemas</Link>
          {!!orgs.length && <Link href="/organizer/new" className="btn-primary">New event</Link>}
        </div>
      </div>
      {created && <p className="mt-6 rounded-xl bg-ok/10 px-4 py-3 text-sm text-ok" role="status">Event created.</p>}
      {!orgs.length && <p className="mt-6 rounded-xl bg-flare/15 px-4 py-3 text-sm">Your account isn’t linked to an organizer yet. Ask an admin to add you to one.</p>}
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {[
          ["Upcoming events and shows", events.length.toLocaleString("en-IN")],
          ["Tickets sold", totals.sold.toLocaleString("en-IN")],
          ["Booking value", rupees(totals.gross)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl border border-line bg-card p-5">
            <p className="text-sm text-muted">{k}</p>
            <p className="mt-1 font-display text-3xl font-bold">{v}</p>
          </div>
        ))}
      </div>
      <div className="mt-8 overflow-x-auto rounded-2xl border border-line bg-card">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-paper text-left text-xs uppercase tracking-wider text-muted">
            <tr><th className="px-4 py-3">Event</th><th className="px-4 py-3">When</th><th className="px-4 py-3">Sold</th><th className="px-4 py-3">Checked in</th><th className="px-4 py-3">Value</th><th className="px-4 py-3">Status</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {events.map((e) => (
              <tr key={e.id}>
                <td className="px-4 py-3"><p className="font-semibold">{e.title}</p><p className="text-xs text-muted">{e.venue}</p></td>
                <td className="px-4 py-3">{dateTimeLabel(e.starts_at)}</td>
                <td className="px-4 py-3">
                  {e.sold} / {e.seat_count.toLocaleString("en-IN")}
                  <span className="mt-1 block h-1.5 w-24 overflow-hidden rounded bg-line"><span className="block h-full bg-brand" style={{ width: `${Math.min(100, (e.sold / e.seat_count) * 100)}%` }} /></span>
                  {e.held > 0 && <span className="text-xs text-muted">{e.held} held now</span>}
                </td>
                <td className="px-4 py-3">{e.checked_in}{e.sold > 0 && <a className="mt-1 block text-xs text-brand underline" href={`/api/organizer/events/${e.id}/attendees`}>Attendee list (CSV)</a>}</td>
                <td className="px-4 py-3">{rupees(e.gross)}</td>
                <td className="px-4 py-3"><EventStatusButtons id={e.id} status={e.status} sold={e.sold} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
