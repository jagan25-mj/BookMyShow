import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Cancellations & refunds", description: "When you can cancel a booking and how refunds work.", alternates: { canonical: "/refunds" } };

export default function Refunds() {
  return (
    <LegalPage title="Cancellations & refunds" updated="14 December 2026">
      <h2>Cancelling a booking</h2>
      <ul>
        <li>You can cancel a booking yourself from <b>My bookings</b> up to 24 hours before the event starts.</li>
        <li>After that, bookings cannot be cancelled, except as described below.</li>
        <li>Cancelling releases every seat in the booking straight away, and its tickets stop working.</li>
      </ul>
      <h2>Refunds</h2>
      <ul>
        <li>When you cancel in time, the ticket price is refunded to the original payment method. Booking fees are not refunded.</li>
        <li>Refunds usually reach you in 5 to 7 working days, depending on your bank.</li>
      </ul>
      <h2>If the organiser cancels or moves the event</h2>
      <p>You get a full refund, booking fees included, without needing to ask. If the event moves to a new date, you can keep your tickets or ask for a full refund.</p>
      <h2>Help</h2>
      <p>Write to <a href={`mailto:${SITE.supportEmail}`}>{SITE.supportEmail}</a> with your booking reference (it starts with GS-).</p>
    </LegalPage>
  );
}
