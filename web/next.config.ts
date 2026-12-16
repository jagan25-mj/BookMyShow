import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";

/**
 * Content Security Policy. Next.js inlines its own bootstrap scripts, so scripts keep
 * 'unsafe-inline'; everything else is limited to this site, plus Razorpay Checkout (its
 * script, its payment frame and its telemetry) for online payment.
 */
const rzp = "https://checkout.razorpay.com https://api.razorpay.com";
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://checkout.razorpay.com${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // Film posters and backdrops come from TMDB's image server.
  "img-src 'self' data: blob: https://*.razorpay.com https://image.tmdb.org",
  "font-src 'self' data:",
  `connect-src 'self' ${rzp} https://lumberjack.razorpay.com${dev ? " ws:" : ""}`,
  `frame-src ${rzp}`,
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(dev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // The organizer's ticket scanner needs this site's camera; "Use my location" picks the nearest city.
  { key: "Permissions-Policy", value: 'camera=(self), microphone=(), geolocation=(self), payment=(self "https://api.razorpay.com" "https://checkout.razorpay.com"), usb=()' },
  // Checkout opens bank and 3-D Secure pages in popups that must be able to report back.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // The 3D engine and venue models change only with a deploy: let browsers and CDNs keep them.
      { source: "/engine/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" }] },
    ];
  },
  // Pages read the signed-in user and live seat data on every request, so they render per request.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
