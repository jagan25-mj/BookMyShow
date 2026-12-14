import { sql } from "@/lib/db";
import { csv, csvResponse } from "@/lib/csv";
import { currentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Every booking in a date range (default: the last 90 days), for accounts and GST returns. */
export async function GET(req: Request) {
  const user = await currentUser();
  if (user?.role !== "admin") return new Response("Forbidden", { status: 403 });
  const url = new URL(req.url);
  const day = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const from = day(url.searchParams.get("from"));
  const to = day(url.searchParams.get("to"));
  const rows = await sql`
    select b.ref, b.created_at, b.status, b.payment, p.email, e.title, e.starts_at,
           (select count(*) from booking_seats s where s.booking_id = b.id)::int as seats,
           b.seats_paise::int, b.fees_paise::int, b.tax_paise::int, b.discount_paise::int, b.total_paise::int, b.promo_code,
           (select pm.provider_payment_id from payments pm where pm.booking_id = b.id limit 1) as payment_id,
           (select coalesce(sum(r.amount_paise), 0) from payments pm join refunds r on r.payment_id = pm.id where pm.booking_id = b.id)::int as refunded_paise
      from bookings b join profiles p on p.user_id = b.user_id join events e on e.id = b.event_id
     where b.created_at >= coalesce(${from}::date::timestamptz, now() - interval '90 days')
       and (${to}::date is null or b.created_at < ${to}::date + 1)
     order by b.created_at desc
     limit 50000`;
  const rupee = (p: number) => (p / 100).toFixed(2);
  const body = csv(
    ["Booking", "Booked at", "Status", "Payment", "Customer email", "Event", "Event starts", "Seats", "Tickets (INR)", "Fees (INR)", "GST (INR)", "Discount (INR)", "Total (INR)", "Offer code", "Razorpay payment", "Refunded (INR)"],
    rows.map((r) => [r.ref, r.created_at, r.status, r.payment, r.email, r.title, r.starts_at, r.seats, rupee(r.seats_paise), rupee(r.fees_paise), rupee(r.tax_paise), rupee(r.discount_paise), rupee(r.total_paise), r.promo_code ?? "", r.payment_id ?? "", rupee(r.refunded_paise)]),
  );
  return csvResponse(`bookings-${from ?? "last90"}-${to ?? "today"}.csv`, body);
}
