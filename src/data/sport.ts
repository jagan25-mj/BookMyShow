import type { Sport, StadiumData } from './types';

/** The words the UI uses for what is played in the middle. */
export interface SportWords {
  sport: Sport;
  /** The playing area: "pitch", "court"... */
  field: string;
  /** Its near edge, as in "heads in front hide the near touchline". */
  edge: string;
  /** Seats at the ends, as in "Behind the goal, East". */
  endZone: string;
  /** Its centre, as in "70 m to the centre spot". */
  centre: string;
  /** Label of the button that aims a seat view at the centre. */
  centreButton: string;
  /** What fans watch go out of sight under a roof edge; null where that doesn't happen. */
  high: string | null;
  /** Shown on a seat ticket. */
  ticket: string;
  /** The VIP box's last perk. */
  perk: string;
}

const WORDS: Record<Sport, SportWords> = {
  football: {
    sport: 'football',
    field: 'pitch',
    edge: 'touchline',
    endZone: 'Behind the goal',
    centre: 'centre spot',
    centreButton: 'Centre spot',
    high: 'high balls',
    ticket: 'Matchday ticket',
    perk: 'Matchday programme and reserved parking',
  },
  cricket: {
    sport: 'cricket',
    field: 'field',
    edge: 'boundary',
    endZone: 'End',
    centre: 'wicket',
    centreButton: 'Wicket',
    high: 'skied catches',
    ticket: 'Match day ticket',
    perk: 'Scorecard, lunch and tea, and reserved parking',
  },
  basketball: {
    sport: 'basketball',
    field: 'court',
    edge: 'sideline',
    endZone: 'Baseline',
    centre: 'centre circle',
    centreButton: 'Centre court',
    high: null,
    ticket: 'Game ticket',
    perk: 'Game-night programme and reserved parking',
  },
  f1: {
    sport: 'f1',
    field: 'track',
    edge: 'edge of the track',
    endZone: 'End',
    centre: 'start line',
    centreButton: 'Start line',
    high: null,
    ticket: 'Race weekend ticket',
    perk: 'Paddock tour and a pit-lane walk',
  },
  cinema: {
    sport: 'cinema',
    field: 'screen',
    edge: 'bottom of the screen',
    endZone: 'Side',
    centre: 'screen',
    centreButton: 'Centre screen',
    high: null,
    ticket: 'Movie ticket',
    perk: 'Recliner seats, popcorn combo and a drink',
  },
};

export function sportOf(data: Pick<StadiumData, 'sport'>): Sport {
  return data.sport ?? 'football';
}

export function wordsFor(data: Pick<StadiumData, 'sport'>): SportWords {
  return WORDS[sportOf(data)];
}
