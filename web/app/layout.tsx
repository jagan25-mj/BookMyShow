import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Inter } from "next/font/google";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { AppBanner } from "@/components/AppBanner";
import { APP } from "@/lib/app-links";
import { SITE } from "@/lib/site";
import "./globals.css";

const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage", display: "swap" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: `${SITE.name}: movies, sports and live events`, template: `%s · ${SITE.name}` },
  description: SITE.tagline,
  applicationName: SITE.name,
  openGraph: { type: "website", siteName: SITE.name, locale: "en_IN", title: `${SITE.name}: see your seat before you book it`, description: SITE.tagline, url: "/" },
  twitter: { card: "summary_large_image", title: `${SITE.name}: see your seat before you book it`, description: SITE.tagline },
  formatDetection: { telephone: false },
  // Safari's own "Open in the app" banner, once the App Store listing exists.
  ...(APP.iosAppId ? { itunes: { appId: APP.iosAppId } } : {}),
};

export const viewport: Viewport = { themeColor: "#0f1424", colorScheme: "light" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" className={`${bricolage.variable} ${inter.variable}`}>
      <body className="min-h-dvh">
        <AppBanner appStoreUrl={APP.appStoreUrl} playStoreUrl={APP.playStoreUrl} name={SITE.name} />
        <SiteHeader />
        <main>{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
