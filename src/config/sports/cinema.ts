import type { StadiumConfig } from '../../data/types';
import { stadiumConfig } from '../stadiumConfig.ts';

/**
 * A cinema auditorium (not a real venue): one raked block of stadium seating, three blocks of
 * seats split by two aisles, facing a 22 m screen. The "pitch" is the floor between the front
 * row and the screen. Run it with STADIUM_CONFIG=cinema.
 */
export const cinemaHall: StadiumConfig = {
  ...stadiumConfig,
  name: 'Cinema Hall',
  sport: 'cinema',
  pitch: { length: 22, width: 14, runoffSide: 1.5, runoffEnd: 1 },
  bowl: { ...stadiumConfig.bowl, cornerRadius: 2, sightlines: 'stand', seatSpacing: 0.55, aisleWidth: 1.1, sectionsPerZone: { sideline: 3, end: 1, corner: 1 } },
  tiers: [
    { id: 1, name: 'Stalls', firstSection: 1, rows: 12, rowDepth: 1.05, rakeDeg: 14, cValue: 120, setback: 0, lift: 0.3, parapet: 0.5, rowLabels: 'letters' },
  ],
  roof: { enabled: true, clearance: 3, cantilever: 16, slopeDeg: 0, thickness: 0.4 },
  stands: { N: null, E: null, W: null, NE: null, NW: null, SE: null, SW: null },
  details: { dugouts: null, playersTunnel: false, scoreboards: [] },
  exterior: { apron: 0 },
  crowd: { home: ['#2b2d42', '#8d99ae', '#edf2f4', '#ef233c', '#3a86ff'] },
};
