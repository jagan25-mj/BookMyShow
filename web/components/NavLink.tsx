"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const active = usePathname().startsWith(href);
  return (
    <Link href={href} aria-current={active ? "page" : undefined} className={`rounded-full px-3 py-1.5 text-sm transition ${active ? "bg-white text-ink" : "text-white/80 hover:text-white"}`}>
      {children}
    </Link>
  );
}
