import type { StadiumConfig } from '../data/types';
import { fourStandsExample } from './examples/fourStands.ts';
import { stadiumConfig } from './stadiumConfig.ts';
import { basketballArena } from './sports/basketball.ts';
import { cricketGround } from './sports/cricket.ts';
import { cinemaHall } from './sports/cinema.ts';
import { f1Grandstand } from './sports/f1.ts';
import { stJamesPark } from './venues/stJamesPark.ts';
import { HALLS, realStadiumConfigs } from './real/index.ts';

/** Configs the data plugin can build, chosen with STADIUM_CONFIG=<name>. Add real venues here. */
export const stadiumConfigs: Record<string, StadiumConfig> = {
  default: stadiumConfig,
  'four-stands': fourStandsExample,
  'st-james-park': stJamesPark,
  cricket: cricketGround,
  basketball: basketballArena,
  f1: f1Grandstand,
  cinema: cinemaHall,
  // Cinema hall templates for real screens, and real stadiums sized to their published capacity.
  ...HALLS,
  ...realStadiumConfigs,
};
