import Link from "next/link";
import { signOutAction } from "@/app/actions/auth";
import { cities, currentCity } from "@/lib/queries";
import { currentUser } from "@/lib/session";
import { sql } from "@/lib/db";
import { SITE } from "@/lib/site";
import { NavLink } from "./NavLink";

export async function SiteHeader() {
  const [user, city, all] = await Promise.all([currentUser(), currentCity(), cities()]);
  const unread = user ? Number((await sql`select count(*) as n from notifications where user_id = ${user.id} and read_at is null`)[0].n) : 0;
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
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Link href="/search" aria-label="Search" className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/20 hover:border-white/60">
            <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          </Link>
          <details className="relative">
            <summary className="cursor-pointer list-none whitespace-nowrap rounded-full border border-white/20 px-3 py-1.5 text-sm hover:border-white/60" data-testid="city-picker">
              <span className="sr-only">City: </span>
              {city.name} <span aria-hidden>▾</span>
            </summary>
            <ul className="absolute right-0 mt-2 w-48 overflow-hidden rounded-xl border border-line bg-card py-1 text-ink shadow-xl">
              {all.map((c) => (
                <li key={c.slug}>
                  <a href={`/city/${c.slug}`} className={`block px-4 py-2 text-sm hover:bg-brand-soft ${c.slug === city.slug ? "font-semibold text-brand" : ""}`}>
                    {c.name}
                  </a>
                </li>
              ))}
            </ul>
          </details>
          {user ? (
            <details className="relative">
              <summary className="flex cursor-pointer list-none items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-sm hover:bg-white/20" data-testid="user-menu">
                <span aria-hidden className="relative grid h-6 w-6 place-items-center rounded-full bg-brand text-xs font-bold">
                  {user.name.slice(0, 1).toUpperCase()}
                  {unread > 0 && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-ink bg-flare" />}
                </span>
                {unread > 0 && <span className="sr-only">{unread} unread notifications</span>}
                <span className="hidden max-w-32 truncate sm:inline">{user.name}</span>
              </summary>
              <ul className="absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border border-line bg-card py-1 text-sm text-ink shadow-xl">
                <li className="border-b border-line px-4 py-2 text-xs text-muted">{user.email}</li>
                <li><Link className="block px-4 py-2 hover:bg-brand-soft" href="/bookings">My bookings</Link></li>
                <li><Link className="block px-4 py-2 hover:bg-brand-soft" href="/profile">Profile &amp; notifications{unread > 0 && <span className="chip ml-2 border-brand py-0 text-brand">{unread}</span>}</Link></li>
                {(user.role === "organizer" || user.role === "admin") && (
                  <li><Link className="block px-4 py-2 hover:bg-brand-soft" href="/organizer">Organizer dashboard</Link></li>
                )}
                {user.role === "admin" && <li><Link className="block px-4 py-2 hover:bg-brand-soft" href="/admin">Admin</Link></li>}
                <li className="border-t border-line">
                  <form action={signOutAction}>
                    <button className="block w-full px-4 py-2 text-left hover:bg-brand-soft">Sign out</button>
                  </form>
                </li>
              </ul>
            </details>
          ) : (
            <Link href="/sign-in" className="btn whitespace-nowrap bg-white px-4 py-1.5 text-ink hover:bg-flare">Sign in</Link>
          )}
        </div>
      </div>
      <nav aria-label="Main (mobile)" className="flex gap-1 border-t border-white/10 px-3 py-1.5 sm:hidden">
        <NavLink href="/movies">Movies</NavLink>
        <NavLink href="/events">Sports &amp; live</NavLink>
      </nav>
    </header>
  );
}
