import Link from "next/link";
import { SITE } from "@/lib/site";
import { HeaderClient } from "./HeaderClient";
import { NavLink } from "./NavLink";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-ink text-white">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:gap-4 sm:px-5">
        <Link href="/" className="flex items-center gap-2" aria-label={`${SITE.name} home`}>
          <span aria-hidden className="grid h-8 w-8 place-items-center rounded-lg bg-flare font-display text-lg font-black text-ink">{SITE.name.slice(0, 1)}</span>
          <span className="font-display text-lg font-bold tracking-tight max-[400px]:sr-only sm:text-xl">{SITE.name}</span>
        </Link>
        <nav aria-label="Main" className="ml-4 hidden items-center gap-1 sm:flex">
          <NavLink href="/movies">Movies</NavLink>
          <NavLink href="/events">Sports &amp; live</NavLink>
          <NavLink href="/venues">Venues</NavLink>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Link href="/search" aria-label="Search" className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/20 hover:border-white/60">
            <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          </Link>
          <HeaderClient />
        </div>
      </div>
      <nav aria-label="Main (mobile)" className="flex gap-1 border-t border-white/10 px-3 py-1.5 sm:hidden">
        <NavLink href="/movies">Movies</NavLink>
        <NavLink href="/events">Sports &amp; live</NavLink>
        <NavLink href="/venues">Venues</NavLink>
      </nav>
    </header>
  );
}
