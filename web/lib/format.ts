const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: 0 });
const inrPaise = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Whole rupees print without decimals (₹670); amounts with paise print both places (₹10.80). */
export const rupees = (paise: number | string | bigint) => {
  const p = Number(paise);
  return (p % 100 === 0 ? inr : inrPaise).format(p / 100);
};

const TZ = "Asia/Kolkata";
export const dayLabel = (d: Date | string) =>
  new Date(d).toLocaleDateString("en-IN", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" });
export const timeLabel = (d: Date | string) =>
  new Date(d).toLocaleTimeString("en-IN", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).toUpperCase();
export const dateTimeLabel = (d: Date | string) => `${dayLabel(d)} · ${timeLabel(d)}`;
/** yyyy-mm-dd of a moment in India, for grouping shows by day. */
export const istDate = (d: Date | string) => new Date(d).toLocaleDateString("en-CA", { timeZone: TZ });
/** "2h 22m", or "Runtime TBA" for a new release whose length isn't published yet. */
export const runtime = (min: number | null | undefined) => (min ? `${Math.floor(min / 60)}h ${min % 60}m` : "Runtime TBA");
