import type { CatalogStadium } from '../../../web/lib/catalog/stadiums.ts';
import type { StadiumConfig, TierConfig } from '../../data/types';
import { stadiumConfig } from '../stadiumConfig.ts';

/**
 * Builds a bowl for a real stadium from the catalog: the right kind of ground (cricket oval,
 * football ground, or football inside an athletics track) with tiers sized so the seat count
 * matches the published capacity. The stands are generic, so the shape is approximate.
 */
export interface RealTuning {
  /** Rows in each tier, front to back. */
  rows: number[];
  /** Seat pitch along a row, metres. */
  seatSpacing: number;
}

const TIER_NAMES = [['Lower'], ['Lower', 'Upper'], ['Lower', 'Middle', 'Upper']];

/** How many tiers a bowl of this size gets. */
export function tierCount(capacity: number): number {
  return capacity >= 75000 ? 3 : capacity >= 20000 ? 2 : 1;
}

/** Share of the rows each tier takes, front to back. */
export function tierShares(capacity: number): number[] {
  const n = tierCount(capacity);
  return n === 3 ? [0.4, 0.22, 0.38] : n === 2 ? [0.55, 0.45] : [1];
}

function tiers(rows: number[]): TierConfig[] {
  const names = TIER_NAMES[rows.length - 1];
  return rows.map((r, i) => ({
    id: i + 1,
    name: names[i],
    firstSection: 100 * (i + 1) + 1,
    rows: r,
    rowDepth: i === 0 ? 0.8 : 0.85,
    rakeDeg: [18, 28, 33][i],
    cValue: 90,
    setback: i === 0 ? 0 : 1.6,
    lift: i === 0 ? 1.2 : 1.9,
    parapet: i === 0 ? 0.5 : 0.7,
    ...(i === 0 && r >= 20 ? { vomitories: { row: 9 } } : {}),
  }));
}

export function realStadiumConfig(s: CatalogStadium, t: RealTuning): StadiumConfig {
  const big = s.capacity >= 60000;
  const crowd = { home: ['#1e3a8a', '#1e3a8a', '#f2f2f2', '#facc15'] };
  const roof = { enabled: true, clearance: 6, cantilever: big ? 22 : 16, slopeDeg: 4, thickness: 0.6 };
  if (s.shape === 'oval') {
    return {
      ...stadiumConfig,
      name: s.name,
      sport: 'cricket',
      pitch: { length: 110, width: 90, runoffSide: 25, runoffEnd: 25 },
      bowl: { ...stadiumConfig.bowl, seatSpacing: t.seatSpacing, cornerRadius: 50, sectionsPerZone: big ? { sideline: 6, end: 4, corner: 6 } : { sideline: 4, end: 3, corner: 5 } },
      tiers: tiers(t.rows),
      roof,
      details: { dugouts: null, playersTunnel: false },
      crowd,
    };
  }
  const athletics = s.shape === 'athletics';
  return {
    ...stadiumConfig,
    name: s.name,
    sport: 'football',
    pitch: { length: 105, width: 68, runoffSide: athletics ? 18 : 8, runoffEnd: athletics ? 30 : 9 },
    bowl: { ...stadiumConfig.bowl, seatSpacing: t.seatSpacing, cornerRadius: athletics ? 40 : 14, sectionsPerZone: big ? { sideline: 8, end: 5, corner: 4 } : { sideline: 6, end: 4, corner: 3 } },
    tiers: tiers(t.rows),
    roof,
    crowd,
  };
}
