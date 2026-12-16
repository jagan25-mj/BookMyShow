import type { StadiumConfig } from '../../data/types';
import { cinemaHall } from '../sports/cinema.ts';

/**
 * Cinema auditorium templates. Seat plans of real screens are not published, so each real
 * screen gets the template nearest its known size (or its kind of cinema): the halls are
 * approximate, and the site says so. Sizes follow common Indian formats.
 */
function hall(name: string, length: number, rows: number, opts: { balcony?: number; spacing?: number; width?: number } = {}): StadiumConfig {
  const stalls = { ...cinemaHall.tiers[0], rows };
  return {
    ...cinemaHall,
    name,
    pitch: { ...cinemaHall.pitch, length, width: opts.width ?? cinemaHall.pitch.width },
    bowl: { ...cinemaHall.bowl, seatSpacing: opts.spacing ?? cinemaHall.bowl.seatSpacing },
    tiers: opts.balcony
      ? [
          { ...stalls, name: 'Stalls' },
          { id: 2, name: 'Balcony', firstSection: 11, rows: opts.balcony, rowDepth: 1.0, rakeDeg: 24, cValue: 120, setback: 0.8, lift: 3.2, parapet: 1.0, rowLabels: 'letters' },
        ]
      : [stalls],
    roof: { ...cinemaHall.roof!, clearance: opts.balcony ? 3 : cinemaHall.roof!.clearance, cantilever: opts.balcony ? 26 : cinemaHall.roof!.cantilever },
  };
}

/** Template id (engine venue name) to config. */
export const HALLS: Record<string, StadiumConfig> = {
  // Recliner-only "lounge" screens: wide seats, few rows.
  'hall-lounge': hall('Lounge screen', 14, 6, { spacing: 0.95, width: 10 }),
  'hall-s': hall('Small screen', 14, 9, { width: 10 }),
  'hall-m': hall('Medium screen', 18, 12, { width: 12 }),
  'hall-l': hall('Large screen', 20, 13, { width: 13 }),
  // Large-format screens (IMAX and similar): a bigger, steeper hall.
  'hall-xl': hall('Large-format screen', 24, 15, { width: 16 }),
  // Single-screen theatre with stalls and a balcony, as in most Indian towns.
  'hall-single': hall('Single-screen theatre', 26, 16, { balcony: 8, width: 18 }),
};
