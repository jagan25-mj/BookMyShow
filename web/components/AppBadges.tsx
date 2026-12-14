import Link from "next/link";
import { APP, appReleased } from "@/lib/app-links";

const Apple = () => (
  <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M16.4 12.6c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.1 1-4 2.4-1.7 3-.4 7.3 1.2 9.7.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.1-.8s1.9.8 3.2.8c1.3 0 2.1-1.2 2.9-2.4.9-1.4 1.3-2.7 1.3-2.8 0 0-2.4-.9-2.4-3.8zM14 5.6c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1 .1 2.1-.6 2.8-1.4z"/></svg>
);
const Play = () => (
  <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M4 2.5v19c0 .4.4.7.8.5l16-9.2c.4-.2.4-.8 0-1L4.8 2c-.4-.2-.8.1-.8.5z"/></svg>
);

/** App Store and Google Play buttons, or "coming soon" until the listings exist. */
export function AppBadges({ dark = false }: { dark?: boolean }) {
  const cls = `inline-flex items-center gap-2.5 rounded-xl px-4 py-2.5 text-left transition ${dark ? "bg-white text-ink hover:bg-white/90" : "bg-ink text-white hover:bg-ink-2"}`;
  if (!appReleased()) {
    return (
      <p className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${dark ? "bg-white/10 text-white" : "bg-brand-soft text-ink"}`}>
        <span aria-hidden className="h-2 w-2 rounded-full bg-flare" />
        Coming soon to the App Store and Google Play
      </p>
    );
  }
  return (
    <div className="flex flex-wrap gap-3">
      {APP.appStoreUrl && (
        <a href={APP.appStoreUrl} className={cls} rel="noopener" data-testid="app-store">
          <Apple />
          <span className="leading-tight"><span className="block text-[10px] opacity-70">Download on the</span><span className="block font-semibold">App Store</span></span>
        </a>
      )}
      {APP.playStoreUrl && (
        <a href={APP.playStoreUrl} className={cls} rel="noopener" data-testid="play-store">
          <Play />
          <span className="leading-tight"><span className="block text-[10px] opacity-70">Get it on</span><span className="block font-semibold">Google Play</span></span>
        </a>
      )}
    </div>
  );
}

export function GetAppLink({ className = "" }: { className?: string }) {
  return <Link href="/app" className={className}>Get the app</Link>;
}
