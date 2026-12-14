import type { Metadata } from "next";
import QRCode from "qrcode";
import { AppBadges } from "@/components/AppBadges";
import { APP, appReleased } from "@/lib/app-links";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Get the app",
  description: `${SITE.name} for Android and iPhone: the 3D view from every seat, and tickets that open at the gate without a signal.`,
};

const FEATURES = [
  ["See your seat in 3D", "The same venue model as the website: tap a seat and look at the screen, pitch or stage from it."],
  ["Tickets that work offline", "Every upcoming ticket is saved on your phone, with its QR code, so it opens at the gate with no data."],
  ["Hold, pay, done", "Seats are held for 10 minutes while you pay with UPI, cards, netbanking or wallets."],
  ["One account", "Sign in with your website account. Bookings made on either show up on both."],
] as const;

export default async function AppPage() {
  const qr = await QRCode.toString(APP.pageUrl, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
  return (
    <div className="mx-auto max-w-5xl px-5 py-12">
      <div className="grid items-center gap-10 md:grid-cols-[1.2fr_1fr]">
        <div>
          <p className="eyebrow">{SITE.name} for Android and iPhone</p>
          <h1 className="mt-2 font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl">Your seat in 3D. Your tickets in your pocket.</h1>
          <p className="mt-4 text-lg text-muted">Everything the website does, plus tickets that open at the gate even when the stadium has no signal.</p>
          <div className="mt-8"><AppBadges /></div>
          {!appReleased() && (
            <p className="mt-4 max-w-md text-sm text-muted">
              The app is on its way to the stores. Until then, everything works here on the website, and your bookings will be waiting in the app when it arrives.
            </p>
          )}
        </div>
        <div className="hidden justify-self-center text-center md:block">
          <div className="w-52 rounded-3xl border border-line bg-card p-4 shadow-[0_20px_50px_-25px_rgba(15,20,36,.5)] [&_svg]:h-auto [&_svg]:w-full" role="img" aria-label="QR code for this page" dangerouslySetInnerHTML={{ __html: qr }} />
          <p className="mt-3 text-sm text-muted">On a computer? Scan this with your phone.</p>
        </div>
      </div>
      <ul className="mt-14 grid gap-4 sm:grid-cols-2">
        {FEATURES.map(([t, d]) => (
          <li key={t} className="rounded-2xl border border-line bg-card p-6">
            <p className="font-display text-lg font-bold">{t}</p>
            <p className="mt-2 text-sm text-muted">{d}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
