import { sql } from "@/lib/db";
import { csv, csvResponse } from "@/lib/csv";
import { organizersFor } from "@/lib/organizers";
import { currentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Everyone holding a valid ticket for one event, for the organizer's gate staff. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user || (user.role !== "organizer" && user.role !== "admin")) return new Response("Forbidden", { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) return new Response("Not found", { status: 404 });
  const orgs = (await organizersFor(user)).map((o) => o.id);
  const ev = await sql`select slug from events where id = ${id} and (organizer_id = any(${orgs}::uuid[]) or ${user.role === "admin"})`;
  if (!ev.length) return new Response("Not found", { status: 404 });
  const rows = await sql`
    select b.ref, coalesce(p.full_name, '') as name, p.email, sec.code as section, ss.row_label, ss.seat_number,
           pr.label as category, bs.price_paise::int, t.checked_in_at, b.created_at
      from tickets t
      join bookings b on b.id = t.booking_id
      join profiles p on p.user_id = b.user_id
      join events e on e.id = t.event_id
      join stadium_seats ss on ss.stadium_id = e.stadium_id and ss.seat_index = t.seat_index
      join stadium_sections sec on sec.stadium_id = ss.stadium_id and sec.section_index = ss.section_index
      join booking_seats bs on bs.booking_id = b.id and bs.seat_index = t.seat_index
      join event_pricing pr on pr.event_id = e.id and pr.price_category = bs.price_category
     where t.event_id = ${id} and t.status = 'valid'
     order by sec.code, ss.row_label, ss.seat_number`;
  const body = csv(
    ["Booking", "Name", "Email", "Section", "Row", "Seat", "Category", "Price (INR)", "Checked in at", "Booked at"],
    rows.map((r) => [r.ref, r.name, r.email, r.section, r.row_label, r.seat_number, r.category, (r.price_paise / 100).toFixed(2), r.checked_in_at ?? "", r.created_at]),
  );
  return csvResponse(`attendees-${ev[0].slug}.csv`, body);
}
