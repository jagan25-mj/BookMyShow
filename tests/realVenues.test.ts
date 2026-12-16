import { describe, expect, it } from 'vitest';
import { STADIUMS, engineVenueFor } from '../web/lib/catalog/stadiums.ts';
import { HALLS, realStadiumConfigs } from '../src/config/real/index.ts';
import { generateStadium } from '../src/data/generateStadium.ts';

const seats = (c: Parameters<typeof generateStadium>[0]) =>
  generateStadium(c).sections.reduce((n, s) => n + s.rows.reduce((m, r) => m + r.seats.length, 0), 0);

describe('real stadiums', () => {
  it('every catalog stadium has a 3D model', () => {
    for (const s of STADIUMS) expect(realStadiumConfigs[engineVenueFor(s)], s.slug).toBeDefined();
  });
  it.each(STADIUMS.map((s) => [s.slug, s] as const))('%s holds its published capacity (within 1%%)', (_, s) => {
    const n = seats(realStadiumConfigs[engineVenueFor(s)]);
    expect(Math.abs(n - s.capacity) / s.capacity).toBeLessThan(0.01);
  });
});

describe('cinema halls', () => {
  it('sizes run from a lounge to a single-screen theatre with a balcony', () => {
    const n = Object.fromEntries(Object.entries(HALLS).map(([k, c]) => [k, seats(c)]));
    expect(n['hall-lounge']).toBeLessThan(n['hall-s']);
    expect(n['hall-s']).toBeLessThan(n['hall-m']);
    expect(n['hall-m']).toBeLessThan(n['hall-l']);
    expect(n['hall-l']).toBeLessThan(n['hall-xl']);
    expect(n['hall-single']).toBeGreaterThan(600);
    expect(generateStadium(HALLS['hall-single']).sections.some((s) => s.tier === 2)).toBe(true);
  });
});
