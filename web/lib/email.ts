import QRCode from "qrcode";
import { sql } from "@/lib/db";
import { dateTimeLabel, rupees } from "@/lib/format";
import { bookingByRef } from "@/lib/queries";
import { SITE } from "@/lib/site";

/**
 * Booking emails through Resend. Off until RESEND_API_KEY and EMAIL_FROM are set
 * (EMAIL_FROM like "Grandstand <tickets@yourdomain.com>", on a domain verified in Resend).
 */
export const emailEnabled = () => !!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM;

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** RESEND_API_BASE points tests at a local stand-in; only loopback addresses are accepted. */
const API = /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(process.env.RESEND_API_BASE ?? "") && process.env.NODE_ENV !== "production"
  ? process.env.RESEND_API_BASE
  : "https://api.resend.com";

interface Mail { to: string; subject: string; html: string; text: string; attachments?: { filename: string; content: string }[] }

async function send(mail: Mail): Promise<void> {
  const res = await fetch(`${API}/emails`, {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, reply_to: SITE.supportEmail, ...mail }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`RESEND_${res.status}: ${(await res.text()).slice(0, 200)}`);
}

function layout(title: string, body: string): string {
  return `<!doctype html><html><body style="margin:0;background:#f6f4ef;font-family:Arial,Helvetica,sans-serif;color:#0f1424">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#0f1424;color:#ffffff;padding:20px 24px;font-size:20px;font-weight:bold">${esc(SITE.name)}</td></tr>
<tr><td style="padding:24px"><h1 style="margin:0 0 12px;font-size:22px">${esc(title)}</h1>${body}</td></tr>
<tr><td style="padding:16px 24px;background:#f6f4ef;color:#6b6f7d;font-size:12px">${esc(SITE.company)} · Questions? Reply to this email or write to ${esc(SITE.supportEmail)}</td></tr>
</table></td></tr></table></body></html>`;
}

/** Sends the confirmation with one QR code per ticket attached. Sent once per booking. */
export async function sendBookingConfirmation(ref: string): Promise<void> {
  if (!emailEnabled()) return;
  const claim = await sql`update bookings set emailed_at = now() where ref = ${ref} and emailed_at is null returning user_id`;
  if (!claim.length) return;
  try {
    const b = await bookingByRef(ref, claim[0].user_id);
    const who = await sql`select email, coalesce(full_name, '') as name from profiles where user_id = ${claim[0].user_id}`;
    if (!b || !who[0]?.email) return;
    const url = `${SITE.url}/bookings/${b.ref}`;
    const rows = b.tickets
      .map((t, i) => `<tr><td style="padding:6px 0;border-bottom:1px solid #e4e0d6">${i + 1}. ${esc(t.label)}</td><td style="padding:6px 0;border-bottom:1px solid #e4e0d6;text-align:right">${esc(`${t.section} · Row ${t.row_label} · Seat ${t.seat_number}`)}</td></tr>`)
      .join("");
    const html = layout("You're booked", `
<p style="margin:0 0 4px;font-size:18px;font-weight:bold">${esc(b.title)}</p>
<p style="margin:0 0 16px;color:#6b6f7d">${esc(dateTimeLabel(b.starts_at))} · ${esc(b.venue_name)}, ${esc(b.city)}</p>
<p style="margin:0 0 8px">Booking <b>${esc(b.ref)}</b></p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">${rows}
<tr><td style="padding:10px 0;font-weight:bold">${b.payment === "paid" ? "Total paid" : "Total"}</td><td style="padding:10px 0;text-align:right;font-weight:bold">${esc(rupees(b.total_paise))}</td></tr></table>
<p style="margin:20px 0"><a href="${esc(url)}" style="display:inline-block;background:#5b3df5;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:999px;font-weight:bold">Show my tickets</a></p>
<p style="margin:0;color:#6b6f7d;font-size:13px">Each seat's QR code is attached. Show it at the entrance; each code works once. You can cancel up to 24 hours before the start from My bookings.</p>
<p style="margin:12px 0 0;color:#6b6f7d;font-size:13px">With the ${esc(SITE.name)} app your tickets open at the gate even without a signal: <a href="${esc(`${SITE.url}/app`)}" style="color:#5b3df5">get the app</a>.</p>`);
    const text = `You're booked: ${b.title}\n${dateTimeLabel(b.starts_at)} · ${b.venue_name}, ${b.city}\nBooking ${b.ref}\n${b.tickets.map((t, i) => `${i + 1}. ${t.label}: ${t.section} Row ${t.row_label} Seat ${t.seat_number}`).join("\n")}\nTotal ${rupees(b.total_paise)}\nTickets: ${url}\nGet the app (tickets work offline): ${SITE.url}/app`;
    const attachments = await Promise.all(
      b.tickets.map(async (t, i) => ({
        filename: `${b.ref}-ticket-${i + 1}-${t.section}-${t.row_label}${t.seat_number}.png`.replace(/[^A-Za-z0-9._-]/g, ""),
        content: (await QRCode.toBuffer(t.code, { type: "png", margin: 2, width: 360, errorCorrectionLevel: "M" })).toString("base64"),
      })),
    );
    await send({ to: who[0].email, subject: `Your tickets: ${b.title} (${b.ref})`, html, text, attachments });
  } catch (err) {
    await sql`update bookings set emailed_at = null where ref = ${ref}`;
    console.error("booking email failed", { ref, err });
  }
}

/** Tells the buyer a booking was cancelled, with the refund if there is one. */
export async function sendCancellation(ref: string): Promise<void> {
  if (!emailEnabled()) return;
  try {
    const rows = await sql`select user_id from bookings where ref = ${ref} and status = 'cancelled'`;
    if (!rows.length) return;
    const b = await bookingByRef(ref, rows[0].user_id);
    const who = await sql`select email from profiles where user_id = ${rows[0].user_id}`;
    if (!b || !who[0]?.email) return;
    const refund = b.refund_paise > 0 ? `A refund of <b>${esc(rupees(b.refund_paise))}</b> is on its way to your original payment method and usually arrives in 5 to 7 working days.` : "";
    const html = layout("Booking cancelled", `<p style="margin:0 0 12px">Booking <b>${esc(b.ref)}</b> for <b>${esc(b.title)}</b> (${esc(dateTimeLabel(b.starts_at))}) was cancelled and its tickets no longer work.</p><p style="margin:0">${refund}</p>`);
    await send({ to: who[0].email, subject: `Cancelled: ${b.title} (${b.ref})`, html, text: `Booking ${b.ref} for ${b.title} was cancelled.${b.refund_paise > 0 ? ` Refund ${rupees(b.refund_paise)} in 5 to 7 working days.` : ""}` });
  } catch (err) {
    console.error("cancellation email failed", { ref, err });
  }
}
