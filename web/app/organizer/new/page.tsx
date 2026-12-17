import { NewEventForm } from "@/components/manage/NewEventForm";
import { NewShowsForm } from "@/components/manage/NewShowsForm";
import { sql } from "@/lib/db";
import { organizersFor } from "@/lib/organizers";
import { requireRole } from "@/lib/session";

export const metadata = { title: "New event" };

export default async function NewEvent() {
  const user = await requireRole("/organizer/new", "organizer", "admin");
  const orgs = await organizersFor(user);
  // Seat maps already built, plus real stadiums whose seat map is built when the event is created.
  const stadiums = (await sql`
    select s.id::text, s.name, s.sport, s.seat_count, v.name as venue, c.name as city
      from stadiums s join venues v on v.id = s.venue_id join cities c on c.slug = v.city_slug
     where s.sport <> 'cinema' and not v.is_demo
    union all
    select 'venue:' || v.id, v.name, 'stadium', v.capacity, v.name, c.name
      from venues v join cities c on c.slug = v.city_slug
     where v.source = 'catalog' and not exists (select 1 from stadiums s where s.venue_id = v.id)
     order by 6, 2`) as Array<{ id: string; name: string; sport: string; seat_count: number; venue: string; city: string }>;
  const screens = (await sql`
    select s.id, s.name, v.name as venue, c.name as city, s.seat_count
      from stadiums s join venues v on v.id = s.venue_id join cities c on c.slug = v.city_slug
     where s.sport = 'cinema' and not v.is_demo and s.retired_at is null
       and (v.partner_organizer_id is null or v.partner_organizer_id = any(${orgs.map((o) => o.id)}::uuid[]))
     order by c.name, v.name, s.name limit 2000`) as Array<{ id: string; name: string; venue: string; city: string; seat_count: number }>;
  const films = (await sql`
    select id, title, languages from movies where source in ('tmdb', 'wikipedia') and release_date > current_date - 90
     order by popularity desc nulls last, title`) as Array<{ id: string; title: string; languages: string[] }>;
  return (
    <div className="mx-auto max-w-2xl px-5 py-10">
      <h1 className="font-display text-4xl font-extrabold tracking-tight">New event</h1>
      <p className="mt-2 text-muted">Pick a venue: every one of its seats goes on sale with the prices you set, by seating zone.</p>
      <NewEventForm orgs={orgs} stadiums={stadiums} />
      <h2 id="shows" className="mt-14 font-display text-3xl font-extrabold tracking-tight">Cinema showtimes</h2>
      <p className="mt-2 text-muted">Add a screen&apos;s real shows for a day. They replace that day&apos;s sample shows on the screen.</p>
      {screens.length ? <NewShowsForm orgs={orgs} screens={screens} films={films} /> : <p className="mt-4 text-sm text-muted">No cinema screens yet: they appear once a city&apos;s cinemas are loaded.</p>}
    </div>
  );
}
