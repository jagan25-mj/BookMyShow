import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { CancelBooking } from "@/components/CancelBooking";
import { dateTimeLabel, rupees } from "@/lib/format";
import { bookingByRef } from "@/lib/queries";
import { requireUser } from "@/lib/session";
import { SITE } from "@/lib/site";

export const metadata = { title: "Booking" };

export default async function BookingPage({ params, searchParams }: { params: Promise<{ ref: string }>; searchParams: Promise<{ new?: string }> }) {
  const { ref } = await params;
  const user = await requireUser(`/bookings/${ref}`);
  const b = await bookingByRef(ref, user.id);
  if (!b) notFound();
  const fresh = (await searchParams).new === "1";
  const qrs = await Promise.all(b.tickets.map((t) => QRCode.toString(t.code, { type: "svg", margin: 1, errorCorrectionLevel: "M" })));
  const cancellable = b.status === "confirmed" && new Date(b.starts_at).getTime() - Date.now() > 24 * 3600 * 1000;
  const isMovie = b.category_slug === "movies";
  return (
    <div className="mx-auto max-w-3xl px-5 py-10">
      {fresh && b.status === "confirmed" && (
        <div className="mb-6 rounded-2xl bg-ok px-5 py-4 text-white" role="status">
          <p className="font-display text-xl font-bold">You’re booked!</p>
          <p className="text-sm text-white/85">Show the QR code for each seat at the entrance.</p>
          <a href={`/api/events/${b.event_id}/calendar`} className="mt-2 inline-block text-sm font-semibold underline">Add to calendar</a>
          <Link href="/app" className="ml-4 mt-2 inline-block text-sm font-semibold underline" data-testid="app-link">Your tickets are in the {SITE.name} app too, offline</Link>
        </div>
      )}
      <p className="eyebrow">Booking {b.ref}</p>
      <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight">{b.title}</h1>
      <p className="mt-1 text-muted">
        {dateTimeLabel(b.starts_at)} · {b.venue_name}, {b.city}
        {isMovie && b.format ? ` · ${b.format} · ${b.language}` : ""}
      </p>
      {b.status === "cancelled" && <p className="mt-4 rounded-lg bg-bad/10 px-4 py-3 text-sm font-semibold text-bad">
        This booking was cancelled. Its tickets no longer work.
        {b.refund_paise > 0 && ` A refund of ${rupees(b.refund_paise)} is on its way to your original payment method (5 to 7 working days).`}
        {b.payment === "paid" && b.refund_paise === 0 && " Your refund is being processed."}
      </p>}

      <ul className="mt-8 grid gap-4 sm:grid-cols-2">
        {b.tickets.map((t, i) => (
          <li key={t.code} className={`overflow-hidden rounded-2xl border border-line bg-card ${t.status === "void" ? "opacity-50" : ""}`} data-testid="ticket">
            <div className="flex items-center justify-between bg-ink px-4 py-3 text-white">
              <span className="font-semibold">{isMovie ? `Row ${t.row_label} · Seat ${t.seat_number}` : `Block ${t.section} · Row ${t.row_label} · Seat ${t.seat_number}`}</span>
              <span className="text-xs text-white/70">{t.label}</span>
            </div>
            <div className="flex items-center gap-4 p-4">
              <div className="w-32 shrink-0 [&_svg]:h-auto [&_svg]:w-full" role="img" aria-label={`QR code for ticket ${i + 1}`} dangerouslySetInnerHTML={{ __html: qrs[i] }} />
              <div className="min-w-0 text-sm">
                <p className="text-muted">Ticket {i + 1} of {b.tickets.length}</p>
                <p className="mt-1 break-all font-mono text-xs">{t.code}</p>
                <p className="mt-2 font-semibold">{t.status === "void" ? "Void" : t.checked_in_at ? "Used at the gate" : "Valid"}</p>
              </div>
            </div>
          </li>
        ))}
      </ul>

      <section className="mt-8 rounded-2xl border border-line bg-card p-5" aria-labelledby="pay">
        <h2 id="pay" className="font-display text-lg font-bold">Summary</h2>
        <dl className="mt-3 space-y-1 text-sm">
          <div className="flex justify-between"><dt>Tickets</dt><dd>{rupees(b.seats_paise)}</dd></div>
          <div className="flex justify-between text-muted"><dt>Convenience fee</dt><dd>{rupees(b.fees_paise)}</dd></div>
          <div className="flex justify-between text-muted"><dt>GST on fee</dt><dd>{rupees(b.tax_paise)}</dd></div>
          {b.discount_paise > 0 && <div className="flex justify-between text-ok"><dt>Offer {b.promo_code}</dt><dd>−{rupees(b.discount_paise)}</dd></div>}
          <div className="flex justify-between border-t border-line pt-2 text-base font-bold"><dt>Total</dt><dd>{rupees(b.total_paise)}</dd></div>
        </dl>
        <p className="mt-3 text-xs text-muted">Payment: {b.payment === "not_required" ? "not taken (online payment is not switched on yet)" : b.payment}.</p>
      </section>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Link href="/bookings" className="btn-ghost">All bookings</Link>
        {cancellable && <CancelBooking bookingRef={b.ref} />}
      </div>
    </div>
  );
}
