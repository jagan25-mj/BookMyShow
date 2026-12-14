import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Privacy policy", description: `What ${SITE.name} collects and how it is used.`, alternates: { canonical: "/privacy" } };

export default function Privacy() {
  return (
    <LegalPage title="Privacy policy" updated="14 December 2026">
      <p>{SITE.company} runs {SITE.name}. This policy explains what we collect, why, and the choices you have. We follow India&apos;s Digital Personal Data Protection Act, 2023.</p>
      <h2>What we collect</h2>
      <ul>
        <li><b>Account details:</b> your name, email address and a securely hashed password.</li>
        <li><b>Bookings:</b> the events, seats and amounts of your bookings, and when tickets are scanned at the gate.</li>
        <li><b>Payments:</b> handled by our payment provider. We keep the payment reference and status, never your card or UPI details.</li>
        <li><b>Technical data:</b> your IP address and browser, kept briefly to protect the site from abuse.</li>
      </ul>
      <h2>How we use it</h2>
      <ul>
        <li>To hold seats, issue tickets, send booking confirmations and let organisers check you in.</li>
        <li>To prevent fraud and abuse, and to meet legal and tax obligations.</li>
      </ul>
      <p>We do not sell your personal data. Event organisers see the names and seats of bookings for their own events only.</p>
      <h2>Cookies</h2>
      <p>We use only the cookies needed to keep you signed in and to remember your city. No advertising cookies.</p>
      <h2>Keeping and deleting data</h2>
      <p>We keep booking records as long as tax law requires. You can ask us to correct your details or delete your account at <a href={`mailto:${SITE.supportEmail}`}>{SITE.supportEmail}</a>.</p>
      <h2>Contact</h2>
      <p>Grievance officer: {SITE.company}, {SITE.city}. Email <a href={`mailto:${SITE.supportEmail}`}>{SITE.supportEmail}</a>.</p>
    </LegalPage>
  );
}
