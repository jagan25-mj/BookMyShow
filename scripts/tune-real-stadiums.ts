// Finds, for every real stadium in web/lib/catalog/stadiums.ts, the tier rows and seat pitch that
// make its 3D bowl hold about its published capacity, and writes src/config/real/tuning.json.
// Run after changing the catalog: node scripts/tune-real-stadiums.ts
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { STADIUMS } from '../web/lib/catalog/stadiums.ts';
import { generateStadium } from '../src/data/generateStadium.ts';
import { realStadiumConfig, tierShares, type RealTuning } from '../src/config/real/realStadium.ts';

/** Seats in the bowl, or 0 when the generator rejects the layout (e.g. too few rows for a tunnel). */
const seatsOf = (t: RealTuning, s: (typeof STADIUMS)[number]) => {
  try {
    return generateStadium(realStadiumConfig(s, t)).sections.reduce((n, x) => n + x.rows.reduce((m, r) => m + r.seats.length, 0), 0);
  } catch {
    return 0;
  }
};

const split = (total: number, shares: number[]) => {
  const rows = shares.map((f) => Math.max(4, Math.round(total * f)));
  return rows;
};

const out: Record<string, RealTuning & { seats: number }> = {};
for (const s of STADIUMS) {
  const shares = tierShares(s.capacity);
  // Smallest total row count whose bowl, at the standard 0.5 m pitch, holds the capacity.
  let lo = 8, hi = 260;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (seatsOf({ rows: split(mid, shares), seatSpacing: 0.5 }, s) >= s.capacity) hi = mid;
    else lo = mid + 1;
  }
  const rows = split(lo, shares);
  // Then widen the seat pitch a little (0.50 to 0.56 m) to come down to the capacity.
  let a = 0.5, b = 0.56;
  for (let i = 0; i < 14; i++) {
    const m = (a + b) / 2;
    if (seatsOf({ rows, seatSpacing: m }, s) >= s.capacity) a = m;
    else b = m;
  }
  const seatSpacing = Math.round(a * 10000) / 10000;
  const seats = seatsOf({ rows, seatSpacing }, s);
  out[s.slug] = { rows, seatSpacing, seats };
  console.log(`${s.slug}: capacity ${s.capacity}, seats ${seats} (${(((seats - s.capacity) / s.capacity) * 100).toFixed(1)}%), rows ${rows.join('/')}, pitch ${seatSpacing}`);
}
writeFileSync(join(import.meta.dirname, '..', 'src', 'config', 'real', 'tuning.json'), JSON.stringify(out, null, 1) + '\n');
