import type { StadiumConfig } from '../../data/types';
import { STADIUMS, engineVenueFor } from '../../../web/lib/catalog/stadiums.ts';
import { HALLS } from './halls.ts';
import { realStadiumConfig, type RealTuning } from './realStadium.ts';
import tuning from './tuning.json';

const tuned = tuning as Record<string, RealTuning>;

/** A 3D model for every real stadium in the catalog, sized to its published capacity. */
export const realStadiumConfigs: Record<string, StadiumConfig> = Object.fromEntries(
  STADIUMS.filter((s) => tuned[s.slug]).map((s) => [engineVenueFor(s), realStadiumConfig(s, tuned[s.slug])]),
);

export { HALLS };
