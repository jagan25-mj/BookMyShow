/** Money and dates the way the website shows them: rupees, India time. */
const TZ = 'Asia/Kolkata';

export function rupees(paise: number | null | undefined): string {
  const p = Number(paise ?? 0);
  const r = p / 100;
  const whole = p % 100 === 0;
  // Indian digit grouping (1,23,456) without relying on Intl support on every phone.
  const [int, frac] = Math.abs(r).toFixed(whole ? 0 : 2).split('.');
  const last3 = int.slice(-3);
  const rest = int.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  const grouped = rest ? `${rest},${last3}` : last3;
  return `${r < 0 ? '−' : ''}₹${grouped}${frac ? `.${frac}` : ''}`;
}

/** The moment shifted to India time, read back with UTC getters. */
const ist = (d: Date | string) => new Date(new Date(d).getTime() + 5.5 * 3600_000);
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const dayLabel = (d: Date | string) => {
  const t = ist(d);
  return `${DAYS[t.getUTCDay()]}, ${t.getUTCDate()} ${MONTHS[t.getUTCMonth()]}`;
};

export const timeLabel = (d: Date | string) => {
  const t = ist(d);
  const h = t.getUTCHours();
  const m = String(t.getUTCMinutes()).padStart(2, '0');
  return `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
};

export const dateTimeLabel = (d: Date | string) => `${dayLabel(d)} · ${timeLabel(d)}`;

/** yyyy-mm-dd in India, for grouping shows by day. */
export const istDate = (d: Date | string) => ist(d).toISOString().slice(0, 10);

/** "2h 22m", or "Runtime TBA" when the length isn't published yet. */
export const runtime = (min: number | null | undefined) => (min ? `${Math.floor(min / 60)}h ${min % 60}m` : "Runtime TBA");

export const countdown = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export { TZ };
