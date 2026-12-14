import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Contact us", description: `Get help with a booking on ${SITE.name}.`, alternates: { canonical: "/contact" } };

export default function Contact() {
  return (
    <LegalPage title="Contact us" updated="14 December 2026">
      <p>We usually reply within one working day.</p>
      <h2>Bookings and tickets</h2>
      <p>Email <a href={`mailto:${SITE.supportEmail}`}>{SITE.supportEmail}</a> with your booking reference (it starts with GS-). Your tickets are always in <Link href="/bookings">My bookings</Link>.</p>
      <h2>Organisers and venues</h2>
      <p>Want to sell tickets with a 3D view from every seat? Write to <a href={`mailto:${SITE.supportEmail}?subject=Selling%20tickets%20on%20${encodeURIComponent(SITE.name)}`}>{SITE.supportEmail}</a> and tell us about your venue.</p>
      <h2>Address</h2>
      <p>{SITE.company}, {SITE.city}</p>
    </LegalPage>
  );
}
