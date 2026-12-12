import type { Metadata } from "next";
import { Bricolage_Grotesque, Inter } from "next/font/google";
import { SiteHeader } from "@/components/SiteHeader";
import "./globals.css";

const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage", display: "swap" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Grandstand: movies, sports and live events", template: "%s · Grandstand" },
  description: "Book movies, matches and concerts, and see the view from your seat in 3D before you buy.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" className={`${bricolage.variable} ${inter.variable}`}>
      <body className="min-h-dvh">
        <SiteHeader />
        <main>{children}</main>
        <footer className="mt-24 border-t border-line bg-ink text-white/70">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-10 text-sm">
            <p>
              <span className="font-display text-lg font-bold text-white">Grandstand</span> · see your seat before you book.
            </p>
            <p>A demo ticketing site. Every event, film and venue is fictional, and no payment is taken.</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
