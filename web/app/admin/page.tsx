import { AdminBookingCancel, RoleEditor } from "@/components/manage/AdminControls";
import { sql } from "@/lib/db";
import { dateTimeLabel, rupees } from "@/lib/format";
import { requireRole } from "@/lib/session";

export const metadata = { title: "Admin" };

export default async function Admin({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await requireRole("/admin", "admin");
  const q = ((await searchParams).q ?? "").trim().slice(0, 80);
  const [stats] = await sql`
    select (select count(*) from profiles)::int as users,
           (select count(*) from bookings where status = 'confirmed')::int as bookings,
           (select count(*) from tickets where status = 'valid')::int as tickets,
           (select coalesce(sum(total_paise), 0) from bookings where status = 'confirmed')::bigint as gross,
           (select count(*) from seat_reservations where status = 'active' and expires_at > now())::int as holds,
           (select count(*) from events where status = 'on_sale' and starts_at > now())::int as on_sale`;
  const users = (await sql`
    select p.user_id, p.email, p.full_name, p.role, p.created_at,
           (select string_agg(o.name, ', ') from organizer_members m join organizers o on o.id = m.organizer_id where m.user_id = p.user_id) as orgs
      from profiles p
     where ${q} = '' or p.email ilike ${"%" + q + "%"} or p.full_name ilike ${"%" + q + "%"}
     order by p.created_at desc limit 50`) as Array<{ user_id: string; email: string; full_name: string | null; role: "customer" | "organizer" | "admin"; orgs: string | null }>;
  const orgs = (await sql`select id, name from organizers order by name`) as Array<{ id: string; name: string }>;
  const bookings = (await sql`
    select b.ref, b.status, b.total_paise::int, b.created_at, p.email, e.title, e.starts_at
      from bookings b join profiles p on p.user_id = b.user_id join events e on e.id = b.event_id
     order by b.created_at desc limit 30`) as Array<{ ref: string; status: string; total_paise: number; created_at: string; email: string; title: string; starts_at: string }>;
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <h1 className="font-display text-4xl font-extrabold tracking-tight">Admin</h1>
      <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-6">
        {[["Users", stats.users], ["Bookings", stats.bookings], ["Valid tickets", stats.tickets], ["Booking value", rupees(stats.gross)], ["Seats held now", stats.holds], ["Events on sale", stats.on_sale]].map(([k, v]) => (
          <div key={k} className="rounded-2xl border border-line bg-card p-4"><p className="text-xs text-muted">{k}</p><p className="mt-1 font-display text-2xl font-bold">{typeof v === "number" ? v.toLocaleString("en-IN") : v}</p></div>
        ))}
      </div>

      <section className="mt-10" aria-labelledby="users">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="users" className="font-display text-2xl font-bold">Users and roles</h2>
          <form className="flex gap-2"><input name="q" defaultValue={q} placeholder="Search email or name" className="field py-2 text-sm" /><button className="btn-ghost">Search</button></form>
        </div>
        <div className="mt-4 overflow-x-auto rounded-2xl border border-line bg-card">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-paper text-left text-xs uppercase tracking-wider text-muted"><tr><th className="px-4 py-3">User</th><th className="px-4 py-3">Organizer</th><th className="px-4 py-3">Role</th></tr></thead>
            <tbody className="divide-y divide-line">
              {users.map((u) => (
                <tr key={u.user_id}>
                  <td className="px-4 py-3"><p className="font-semibold">{u.full_name ?? "—"}</p><p className="text-xs text-muted">{u.email}</p></td>
                  <td className="px-4 py-3 text-muted">{u.orgs ?? "—"}</td>
                  <td className="px-4 py-3"><RoleEditor userId={u.user_id} role={u.role} orgs={orgs} self={u.user_id === me.id} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-10" aria-labelledby="recent">
        <h2 id="recent" className="font-display text-2xl font-bold">Recent bookings</h2>
        <div className="mt-4 overflow-x-auto rounded-2xl border border-line bg-card">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-paper text-left text-xs uppercase tracking-wider text-muted"><tr><th className="px-4 py-3">Booking</th><th className="px-4 py-3">Event</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Total</th><th className="px-4 py-3"></th></tr></thead>
            <tbody className="divide-y divide-line">
              {bookings.map((b) => (
                <tr key={b.ref}>
                  <td className="px-4 py-3 font-mono text-xs">{b.ref}<span className="block font-sans text-muted">{dateTimeLabel(b.created_at)}</span></td>
                  <td className="px-4 py-3">{b.title}<span className="block text-xs text-muted">{dateTimeLabel(b.starts_at)}</span></td>
                  <td className="px-4 py-3">{b.email}</td>
                  <td className="px-4 py-3">{rupees(b.total_paise)}</td>
                  <td className="px-4 py-3">{b.status === "confirmed" ? <AdminBookingCancel bookingRef={b.ref} /> : <span className="chip text-bad">Cancelled</span>}</td>
                </tr>
              ))}
              {!bookings.length && <tr><td colSpan={5} className="px-4 py-8 text-center text-muted">No bookings yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
