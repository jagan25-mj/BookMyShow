import Link from "next/link";
import QRCode from "qrcode";
import { APP } from "@/lib/app-links";
import { AppBadges } from "./AppBadges";

/** "Get the app" section: what the app adds, store buttons, and a QR code for desktop visitors. */
export async function AppPromo() {
  const qr = await QRCode.toString(APP.pageUrl, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0f1424", light: "#ffffff" } });
  return (
    <section className="mx-auto mt-16 max-w-6xl px-5" aria-labelledby="get-app">
      <div className="relative overflow-hidden rounded-3xl bg-ink px-6 py-10 text-white sm:px-10">
        <div aria-hidden className="absolute -right-20 -top-24 h-72 w-72 rounded-full bg-brand/40 blur-3xl" />
        <div className="relative grid items-center gap-8 md:grid-cols-[1fr_auto]">
          <div>
            <p className="eyebrow text-white/60">Grandstand for Android and iPhone</p>
            <h2 id="get-app" className="mt-2 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Your tickets, even with no signal.</h2>
            <ul className="mt-4 space-y-1.5 text-white/80">
              <li>· The same 3D view from every seat, in your pocket</li>
              <li>· Tickets saved on your phone: they open at the gate without data</li>
              <li>· Same account and bookings as the website</li>
            </ul>
            <div className="mt-6 flex flex-wrap items-center gap-4">
              <AppBadges dark />
              <Link href="/app" className="text-sm font-semibold text-flare hover:underline">More about the app ›</Link>
            </div>
          </div>
          <div className="hidden text-center md:block">
            <div className="w-36 rounded-2xl bg-white p-2 [&_svg]:h-auto [&_svg]:w-full" role="img" aria-label="QR code that opens the app page on your phone" dangerouslySetInnerHTML={{ __html: qr }} />
            <p className="mt-2 text-xs text-white/60">Scan with your phone</p>
          </div>
        </div>
      </div>
    </section>
  );
}
