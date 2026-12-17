import { AdminBookingCancel, PromoForm, PromoToggle, RefundRetry, RoleEditor, RollForward } from "@/components/manage/AdminControls";
import { CinemaPartnerForm } from "@/components/manage/CinemaPartnerForm";
import { DataSources } from "@/components/manage/DataSources";
import Link from "next/link";
import { sql } from "@/lib/db";
import { dateTimeLabel, rupees } from "@/lib/format";
import { currentCity } from "@/lib/queries";
import { requireRole } from "@/lib/session";

export const metadata = { title: "Admin" };

const PAYMENT: Record<string, string> = { not_required: "No payment", pending: "Pending", paid: "Paid", refunded: "Refunded" };

export default async function Admin({ searchParams }: { searchParams: Promise<{ q?: string; b?: string; bs?: string }> }) {
  const me = await requireRole("/admin", "admin");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const bq = (sp.b ?? "").trim().slice(0, 80);
  const bs = sp.bs === "confirmed" || sp.bs === "cancelled" || sp.bs === "refund_pending" ? sp.bs : "";
  const [stats] = await sql`
    select (select count(*) from profiles)::int as users,
           (select count(*) from bookings where status = 'confirmed')::int as bookings,
           (select count(*) from tickets where status = 'valid')::int as tickets,
           (select coalesce(sum(total_paise), 0) from bookings where status = 'confirmed')::bigint as gross,
           (select count(*) from seat_reservations where status = 'active' and expires_at > now())::int as holds,
           (select count(*) from events where status = 'on_sale' and starts_at > now())::int as on_sale,
           (select coalesce(sum(amount_paise), 0) from payments where status in ('captured', 'refunded', 'refund_pending'))::bigint as collected,
           (select coalesce(sum(amount_paise), 0) from refunds)::bigint as refunded,
           (select count(*) from events e where e.starts_at < now() and e.status in ('on_sale', 'sold_out') and e.source = 'organizer'
               and not exists (select 1 from bookings b where b.event_id = e.id))::int as stale`;
  const promos = (await sql`
    select p.code, p.title, p.percent_off, p.flat_off_paise::int, p.ends_at, p.is_active,
           (select count(*) from bookings b where b.promo_code = p.code and b.status = 'confirmed')::int as uses
      from promotions p order by p.is_active desc, p.ends_at desc limit 50`) as Array<{ code: string; title: string; percent_off: number | null; flat_off_paise: number | null; ends_at: string; is_active: boolean; uses: number }>;
  const users = (await sql`
    select p.user_id, p.email, p.full_name, p.role, p.created_at,
           (select string_agg(o.name, ', ') from organizer_members m join organizers o on o.id = m.organizer_id where m.user_id = p.user_id) as orgs
      from profiles p
     where ${q} = '' or p.email ilike ${"%" + q + "%"} or p.full_name ilike ${"%" + q + "%"}
     order by p.created_at desc limit 50`) as Array<{ user_id: string; email: string; full_name: string | null; role: "customer" | "organizer" | "admin"; orgs: string | null }>;
  const orgs = (await sql`select id, name from organizers order by name`) as Array<{ id: string; name: string }>;
  const partners = (await sql`
    select v.id, v.name, c.name as city, o.name as organizer,
           (select count(*) from stadiums s where s.venue_id = v.id and s.retired_at is null and s.engine_venue = 'custom')::int as drawn,
           (select count(*) from stadiums s where s.venue_id = v.id and s.retired_at is null)::int as screens
      from venues v join cities c on c.slug = v.city_slug join organizers o on o.id = v.partner_organizer_id
     order by c.name, v.name limit 100`) as Array<{ id: string; name: string; city: string; organizer: string; drawn: number; screens: number }>;
  const bookings = (await sql`
    select b.ref, b.status, b.payment, b.total_paise::int, b.created_at, p.email, e.title, e.starts_at,
           exists (select 1 from payments pm where pm.booking_id = b.id and pm.status = 'refund_pending') as refund_pending
      from bookings b join profiles p on p.user_id = b.user_id join events e on e.id = b.event_id
     where (${bq} = '' or b.ref = upper(${bq}) or p.email ilike ${"%" + bq + "%"} or e.title ilike ${"%" + bq + "%"})
       and (${bs} = '' or b.status::text = ${bs}
            or (${bs} = 'refund_pending' and exists (select 1 from payments pm where pm.booking_id = b.id and pm.status = 'refund_pending')))
     order by b.created_at desc limit 50`) as Array<{ ref: string; status: string; payment: string; total_paise: number; created_at: string; email: string; title: string; starts_at: string; refund_pending: boolean }>;
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <h1 className="font-display text-4xl font-extrabold tracking-tight">Admin</h1>
      <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        {[["Users", stats.users], ["Bookings", stats.bookings], ["Valid tickets", stats.tickets], ["Booking value", rupees(stats.gross)], ["Collected online", rupees(stats.collected)], ["Refunded", rupees(stats.refunded)], ["Seats held now", stats.holds], ["Events on sale", stats.on_sale]].map(([k, v]) => (
          <div key={k} className="rounded-2xl border border-line bg-card p-4"><p className="text-xs text-muted">{k}</p><p className="mt-1 font-display text-2xl font-bold">{typeof v === "number" ? v.toLocaleString("en-IN") : v}</p></div>
        ))}
      </div>

      <RollForward past={stats.stale} />

      <DataSources city={await currentCity()} />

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
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="recent" className="font-display text-2xl font-bold">Bookings</h2>
          <form className="flex flex-wrap gap-2">
            <input type="hidden" name="q" value={q} />
            <input name="b" defaultValue={bq} placeholder="Ref, email or event" className="field w-56 py-2 text-sm" />
            <select name="bs" defaultValue={bs} aria-label="Status" className="field w-auto py-2 text-sm">
              <option value="">All</option><option value="confirmed">Confirmed</option><option value="cancelled">Cancelled</option><option value="refund_pending">Refund stuck</option>
            </select>
            <button className="btn-ghost">Filter</button>
          </form>
        </div>
        <form action="/api/admin/bookings" className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">Export bookings (CSV) from</span>
          <input type="date" name="from" aria-label="From" className="field w-auto py-1.5 text-sm" />
          <span className="text-muted">to</span>
          <input type="date" name="to" aria-label="To" className="field w-auto py-1.5 text-sm" />
          <button className="btn-ghost py-1.5">Download</button>
        </form>
        <div className="mt-4 overflow-x-auto rounded-2xl border border-line bg-card">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-paper text-left text-xs uppercase tracking-wider text-muted"><tr><th className="px-4 py-3">Booking</th><th className="px-4 py-3">Event</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Total</th><th className="px-4 py-3">Payment</th><th className="px-4 py-3"></th></tr></thead>
            <tbody className="divide-y divide-line">
              {bookings.map((b) => (
                <tr key={b.ref}>
                  <td className="px-4 py-3 font-mono text-xs">{b.ref}<span className="block font-sans text-muted">{dateTimeLabel(b.created_at)}</span></td>
                  <td className="px-4 py-3">{b.title}<span className="block text-xs text-muted">{dateTimeLabel(b.starts_at)}</span></td>
                  <td className="px-4 py-3">{b.email}</td>
                  <td className="px-4 py-3">{rupees(b.total_paise)}</td>
                  <td className="px-4 py-3"><span className="chip">{PAYMENT[b.payment] ?? b.payment}</span></td>
                  <td className="px-4 py-3">
                    {b.status === "confirmed" ? <AdminBookingCancel bookingRef={b.ref} /> : <span className="chip text-bad">Cancelled</span>}
                    {b.refund_pending && <RefundRetry bookingRef={b.ref} />}
                  </td>
                </tr>
              ))}
              {!bookings.length && <tr><td colSpan={6} className="px-4 py-8 text-center text-muted">No bookings yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      <section className="mt-10" aria-labelledby="offers">
        <h2 id="offers" className="font-display text-2xl font-bold">Offer codes</h2>
        <div className="mt-4 grid items-start gap-6 lg:grid-cols-[1fr_360px]">
          <div className="overflow-x-auto rounded-2xl border border-line bg-card">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-paper text-left text-xs uppercase tracking-wider text-muted"><tr><th className="px-4 py-3">Code</th><th className="px-4 py-3">Discount</th><th className="px-4 py-3">Ends</th><th className="px-4 py-3">Used</th><th className="px-4 py-3"></th></tr></thead>
              <tbody className="divide-y divide-line">
                {promos.map((p) => (
                  <tr key={p.code}>
                    <td className="px-4 py-3"><p className="font-mono font-semibold">{p.code}</p><p className="text-xs text-muted">{p.title}</p></td>
                    <td className="px-4 py-3">{p.percent_off ? `${p.percent_off}%` : rupees(p.flat_off_paise ?? 0)}</td>
                    <td className="px-4 py-3">{dateTimeLabel(p.ends_at)}</td>
                    <td className="px-4 py-3">{p.uses}</td>
                    <td className="px-4 py-3"><PromoToggle code={p.code} active={p.is_active} /></td>
                  </tr>
                ))}
                {!promos.length && <tr><td colSpan={5} className="px-4 py-8 text-center text-muted">No offer codes yet.</td></tr>}
              </tbody>
            </table>
          </div>
          <PromoForm />
        </div>
      </section>
      <section className="mt-10" aria-labelledby="partners">
        <h2 id="partners" className="font-display text-2xl font-bold">Cinema partners</h2>
        <p className="mt-1 text-sm text-muted">A cinema linked to its organizer runs its own shows and draws its own halls; Grandstand stops making sample shows there.</p>
        <CinemaPartnerForm orgs={orgs} />
        {!!partners.length && (
          <ul className="mt-4 divide-y divide-line rounded-2xl border border-line bg-card text-sm">
            {partners.map((p) => (
              <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-2 px-5 py-3">
                <Link href={`/organizer/cinemas/${p.id}`} className="font-semibold hover:underline">{p.name}, {p.city}</Link>
                <span className="text-muted">{p.organizer} · {p.drawn} of {p.screens} screens drawn</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
