import Link from "next/link";
import { SITE, paymentsEnabled } from "@/lib/site";

export function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="mt-24 border-t border-line bg-ink text-white/70">
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-12 text-sm sm:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <p className="font-display text-lg font-bold text-white">{SITE.name}</p>
          <p className="mt-2 max-w-sm">See your seat before you book it. Movies, sports and live events with a 3D view from every seat.</p>
          {!paymentsEnabled() && (
            <p className="mt-4 max-w-sm rounded-lg bg-white/5 px-3 py-2 text-xs text-white/60">
              Preview edition: events are samples and no payment is taken.
            </p>
          )}
        </div>
        <nav aria-label="Browse">
          <p className="font-semibold text-white">Browse</p>
          <ul className="mt-3 space-y-2">
            <li><Link className="hover:text-white" href="/movies">Movies</Link></li>
            <li><Link className="hover:text-white" href="/events">Sports &amp; live</Link></li>
            <li><Link className="hover:text-white" href="/bookings">My bookings</Link></li>
            <li><Link className="font-semibold text-flare hover:text-white" href="/app">Get the app</Link></li>
          </ul>
        </nav>
        <nav aria-label="Company">
          <p className="font-semibold text-white">Help &amp; policies</p>
          <ul className="mt-3 space-y-2">
            <li><Link className="hover:text-white" href="/contact">Contact us</Link></li>
            <li><Link className="hover:text-white" href="/refunds">Cancellations &amp; refunds</Link></li>
            <li><Link className="hover:text-white" href="/terms">Terms of use</Link></li>
            <li><Link className="hover:text-white" href="/privacy">Privacy policy</Link></li>
          </ul>
        </nav>
      </div>
      <div className="border-t border-white/10">
        <p className="mx-auto max-w-6xl px-5 py-5 text-xs text-white/50">© {year} {SITE.company}. All rights reserved.</p>
      </div>
    </footer>
  );
}
