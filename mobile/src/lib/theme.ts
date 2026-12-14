/** Grandstand's colours, the same as the website's. */
export const C = {
  ink: '#0f1424',
  ink2: '#1b2238',
  paper: '#f6f4ef',
  card: '#ffffff',
  line: '#e4e0d6',
  muted: '#6b6f7d',
  brand: '#5b3df5',
  brandDark: '#4a2ee0',
  brandSoft: '#ece8ff',
  flare: '#ffb020',
  ok: '#1f9d55',
  bad: '#c2362f',
  vip: '#d4af37',
  seatFree: '#22a559',
  seatSelected: '#2f6fed',
  seatHeld: '#f08a24',
  white: '#ffffff',
} as const;

export const R = { sm: 8, md: 12, lg: 16, xl: 22, pill: 999 } as const;
export const S = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

/** HSL to hex, for the generated poster colours. */
export function hsl(h: number, s: number, l: number): string {
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const x = (v: number) => Math.round(v * 255).toString(16).padStart(2, '0');
  return `#${x(f(0))}${x(f(8))}${x(f(4))}`;
}
