import { NewEventForm } from "@/components/manage/NewEventForm";
import { sql } from "@/lib/db";
import { organizersFor } from "@/lib/organizers";
import { requireRole } from "@/lib/session";

export const metadata = { title: "New event" };

export default async function NewEvent() {
  const user = await requireRole("/organizer/new", "organizer", "admin");
  const orgs = await organizersFor(user);
  const stadiums = (await sql`
    select s.id, s.name, s.sport, s.seat_count, v.name as venue, c.name as city
      from stadiums s join venues v on v.id = s.venue_id join cities c on c.slug = v.city_slug
     where s.sport <> 'cinema' order by c.name, v.name`) as Array<{ id: string; name: string; sport: string; seat_count: number; venue: string; city: string }>;
  return (
    <div className="mx-auto max-w-2xl px-5 py-10">
      <h1 className="font-display text-4xl font-extrabold tracking-tight">New event</h1>
      <p className="mt-2 text-muted">Pick a venue: every one of its seats goes on sale with the prices you set, by seating zone.</p>
      <NewEventForm orgs={orgs} stadiums={stadiums} />
    </div>
  );
}
