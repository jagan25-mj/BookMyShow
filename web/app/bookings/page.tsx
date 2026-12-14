import Link from "next/link";
import { dateTimeLabel, rupees } from "@/lib/format";
import { myBookings } from "@/lib/queries";
import { requireUser } from "@/lib/session";

export const metadata = { title: "My bookings" };

export default async function Bookings() {
  const user = await requireUser("/bookings");
  const list = await myBookings(user.id);
  const upcoming = list.filter((b) => new Date(b.starts_at) > new Date() && b.status === "confirmed");
  const rest = list.filter((b) => !upcoming.includes(b));
  const Row = ({ b }: { b: (typeof list)[number] }) => (
    <li>
      <Link href={`/bookings/${b.ref}`} className="flex items-center gap-4 rounded-2xl border border-line bg-card p-4 transition hover:border-ink" data-testid="booking-row">
        <span aria-hidden className="h-14 w-14 shrink-0 rounded-xl" style={{ background: `linear-gradient(135deg, hsl(${b.hero_hue} 70% 45%), #0f1424)` }} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{b.title}</span>
          <span className="block text-sm text-muted">{dateTimeLabel(b.starts_at)} · {b.venue_name}, {b.city}</span>
          <span className="block text-sm text-muted">{b.seats} ticket{b.seats === 1 ? "" : "s"} · {rupees(b.total_paise)} · {b.ref}</span>
        </span>
        {b.status === "cancelled" && <span className="chip border-bad text-bad">Cancelled</span>}
      </Link>
    </li>
  );
  return (
    <div className="mx-auto max-w-3xl px-5 py-10">
      <h1 className="font-display text-4xl font-extrabold tracking-tight">My bookings</h1>
      {!!upcoming.length && (
        <p className="mt-3 text-sm text-muted">
          Going without data? <Link href="/app" className="font-semibold text-brand">Get the app</Link>: it keeps these tickets on your phone so they open at the gate offline.
        </p>
      )}
      {!list.length && (
        <p className="mt-8 rounded-2xl border border-dashed border-line p-10 text-center text-muted">
          No bookings yet. <Link href="/movies" className="font-semibold text-brand">Find a film</Link> or <Link href="/events" className="font-semibold text-brand">a match</Link>.
        </p>
      )}
      {!!upcoming.length && (
        <section className="mt-8">
          <h2 className="eyebrow">Upcoming</h2>
          <ul className="mt-3 space-y-3">{upcoming.map((b) => <Row key={b.ref} b={b} />)}</ul>
        </section>
      )}
      {!!rest.length && (
        <section className="mt-10">
          <h2 className="eyebrow">Past and cancelled</h2>
          <ul className="mt-3 space-y-3 opacity-80">{rest.map((b) => <Row key={b.ref} b={b} />)}</ul>
        </section>
      )}
    </div>
  );
}
