import type { SeatState } from './types';

/** Seat status codes the 3D map uses. */
export const SEAT = { available: 0, held: 1, booked: 2, blocked: 3 } as const;

export type TapResult =
  | { kind: 'select'; selected: number[] }
  | { kind: 'deselect'; selected: number[] }
  | { kind: 'notice'; message: string };

/**
 * What a tap on a seat does, as on the website: while seats are held nothing changes; a picked
 * seat is let go; a free seat is added up to the limit; a taken seat is refused.
 */
export function tapSeat(index: number, selected: number[], taken: Set<number>, maxSelect: number, holding: boolean): TapResult {
  if (holding) return { kind: 'notice', message: 'Your seats are held. Tap “Change seats” to pick different ones.' };
  if (selected.includes(index)) return { kind: 'deselect', selected: selected.filter((i) => i !== index) };
  if (taken.has(index)) return { kind: 'notice', message: "That seat isn't available." };
  if (selected.length >= maxSelect) return { kind: 'notice', message: `You can book up to ${maxSelect} seats at once.` };
  return { kind: 'select', selected: [...selected, index] };
}

/** Seats someone else has, leaving out the caller's own hold. */
export function takenSeats(state: Pick<SeatState, 'held' | 'booked' | 'blocked'>, own: number[] = []): Set<number> {
  const mine = new Set(own);
  const out = new Set<number>();
  for (const i of state.held) if (!mine.has(i)) out.add(i);
  for (const i of state.booked) out.add(i);
  for (const i of state.blocked) out.add(i);
  return out;
}

/** After a poll: picked seats that someone else took drop out of the selection. */
export function dropTaken(selected: number[], taken: Set<number>): { kept: number[]; lost: number } {
  const kept = selected.filter((i) => !taken.has(i));
  return { kept, lost: selected.length - kept.length };
}

/** Seconds left on a hold, never below zero. */
export function secondsLeft(expiresAt: string | null | undefined, now = Date.now()): number {
  if (!expiresAt) return 0;
  return Math.max(0, Math.floor((new Date(expiresAt).getTime() - now) / 1000));
}

/** The sum of seat prices for the picked seats, from each seat's section category. */
export function subtotal(sectionIndexes: number[], sectionCategory: string[], prices: Map<string, number>): number {
  return sectionIndexes.reduce((n, s) => n + (prices.get(sectionCategory[s]) ?? 0), 0);
}
