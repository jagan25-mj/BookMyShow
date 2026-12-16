"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { signOutAction } from "@/app/actions/auth";
import { LocateMe } from "./LocateMe";

interface Me {
  user: { name: string; email: string; role: "customer" | "organizer" | "admin" } | null;
  unread: number;
  city: { slug: string; name: string };
  cities: { slug: string; name: string }[];
}

/** The visitor-specific half of the header, loaded after the page so pages can be cached. */
export function HeaderClient() {
  const path = usePathname();
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Me | null) => live && d && setMe(d))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [path]);

  if (!me) return <span aria-hidden className="h-9 w-40 animate-pulse rounded-full bg-white/10" />;
  const { user, city, unread } = me;
  return (
    <>
      <details className="relative">
        <summary className="cursor-pointer list-none whitespace-nowrap rounded-full border border-white/20 px-3 py-1.5 text-sm hover:border-white/60" data-testid="city-picker">
          <span className="sr-only">City: </span>
          {city.name} <span aria-hidden>▾</span>
        </summary>
        <ul className="absolute right-0 mt-2 max-h-[70vh] w-56 overflow-y-auto rounded-xl border border-line bg-card py-1 text-ink shadow-xl">
          <li className="border-b border-line px-4 py-2 text-sm text-brand">
            <LocateMe label="Use my location" />
          </li>
          {me.cities.map((c) => (
            <li key={c.slug}>
              <a href={`/city/${c.slug}?back=${encodeURIComponent(path)}`} className={`block px-4 py-2 text-sm hover:bg-brand-soft ${c.slug === city.slug ? "font-semibold text-brand" : ""}`}>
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
            {(user.role === "organizer" || user.role === "admin") && <li><Link className="block px-4 py-2 hover:bg-brand-soft" href="/organizer">Organizer dashboard</Link></li>}
            {user.role === "admin" && <li><Link className="block px-4 py-2 hover:bg-brand-soft" href="/admin">Admin</Link></li>}
            <li className="border-t border-line">
              <form action={signOutAction}>
                <button className="block w-full px-4 py-2 text-left hover:bg-brand-soft">Sign out</button>
              </form>
            </li>
          </ul>
        </details>
      ) : (
        <Link href={`/sign-in?next=${encodeURIComponent(path)}`} className="btn whitespace-nowrap bg-white px-4 py-1.5 text-ink hover:bg-flare">Sign in</Link>
      )}
    </>
  );
}
