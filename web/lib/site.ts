/** Who runs the site and where it lives. Set these in the host's environment when the site goes to a client. */
const env = (k: string, d: string) => (process.env[k] ?? "").trim() || d;

export const SITE = {
  name: env("SITE_NAME", "Grandstand"),
  url: env("SITE_URL", "https://grandstand-82jz.onrender.com").replace(/\/+$/, ""),
  company: env("SITE_COMPANY", "Grandstand Ticketing"),
  supportEmail: env("SUPPORT_EMAIL", "support@grandstand.example"),
  city: env("SITE_COMPANY_CITY", "Bengaluru, India"),
  tagline: "Book movies, matches and concerts, and see the view from your seat in 3D before you buy.",
};

/** True once a payment provider is configured; until then the site says no payment is taken. */
export const paymentsEnabled = () => !!process.env.RAZORPAY_KEY_ID && !!process.env.RAZORPAY_KEY_SECRET;
