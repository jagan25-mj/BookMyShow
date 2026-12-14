import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Terms of use", description: `The terms for using ${SITE.name} and booking tickets.`, alternates: { canonical: "/terms" } };

export default function Terms() {
  return (
    <LegalPage title="Terms of use" updated="14 December 2026">
      <p>These terms apply when you use {SITE.name} (&quot;we&quot;, &quot;us&quot;), run by {SITE.company}, to browse events or book tickets. By creating an account or booking, you agree to them.</p>
      <h2>Your account</h2>
      <ul>
        <li>Give accurate details and keep your password private. You are responsible for bookings made from your account.</li>
        <li>We may suspend accounts that abuse the service, resell tickets in bulk, or try to get around booking limits.</li>
      </ul>
      <h2>Booking tickets</h2>
      <ul>
        <li>Seats you pick are held for 10 minutes. If you do not complete the booking in that time, they are released to other fans.</li>
        <li>Each event sets a limit on tickets per booking. Prices shown include the seat price; booking fees and taxes are shown before you confirm.</li>
        <li>The 3D seat view is an illustration of the view from your seat. Real views can differ because of people, weather, temporary structures and stage set-up.</li>
        <li>The organiser of each event is responsible for the event itself, including its timing, line-up and entry rules.</li>
      </ul>
      <h2>Tickets and entry</h2>
      <ul>
        <li>Each ticket has a QR code that can be scanned once. Do not share it: the first scan admits the holder.</li>
        <li>Venues may refuse entry under their own rules, for example age limits or prohibited items.</li>
      </ul>
      <h2>Cancellations</h2>
      <p>See <Link href="/refunds">Cancellations &amp; refunds</Link>.</p>
      <h2>Liability</h2>
      <p>We provide the service with reasonable care. To the extent the law allows, our liability for any booking is limited to the amount you paid for it.</p>
      <h2>Changes and contact</h2>
      <p>We may update these terms; the date above shows the latest version. Questions: <a href={`mailto:${SITE.supportEmail}`}>{SITE.supportEmail}</a>.</p>
    </LegalPage>
  );
}
