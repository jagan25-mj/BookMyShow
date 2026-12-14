import { dropTaken, secondsLeft, subtotal, takenSeats, tapSeat } from '../selection';

describe('tapSeat', () => {
  const none = new Set<number>();
  it('adds a free seat', () => {
    expect(tapSeat(5, [], none, 4, false)).toEqual({ kind: 'select', selected: [5] });
  });
  it('lets go of a picked seat', () => {
    expect(tapSeat(5, [3, 5], none, 4, false)).toEqual({ kind: 'deselect', selected: [3] });
  });
  it('refuses a taken seat', () => {
    expect(tapSeat(5, [], new Set([5]), 4, false).kind).toBe('notice');
  });
  it('stops at the per-order limit', () => {
    const r = tapSeat(9, [1, 2], none, 2, false);
    expect(r).toEqual({ kind: 'notice', message: 'You can book up to 2 seats at once.' });
  });
  it('changes nothing while seats are held', () => {
    expect(tapSeat(9, [1], none, 4, true).kind).toBe('notice');
  });
});

describe('takenSeats', () => {
  it('leaves out the caller’s own hold but keeps booked and blocked', () => {
    const t = takenSeats({ held: [1, 2, 3], booked: [4], blocked: [5] }, [2, 3]);
    expect([...t].sort()).toEqual([1, 4, 5]);
  });
});

describe('dropTaken', () => {
  it('drops picked seats someone else took', () => {
    expect(dropTaken([1, 2, 3], new Set([2]))).toEqual({ kept: [1, 3], lost: 1 });
  });
});

describe('secondsLeft', () => {
  it('counts down and never goes below zero', () => {
    const now = Date.parse('2026-01-01T10:00:00Z');
    expect(secondsLeft('2026-01-01T10:01:30Z', now)).toBe(90);
    expect(secondsLeft('2026-01-01T09:59:00Z', now)).toBe(0);
    expect(secondsLeft(null, now)).toBe(0);
  });
});

describe('subtotal', () => {
  it('prices seats by their section’s category', () => {
    expect(subtotal([0, 1, 1], ['A', 'B'], new Map([['A', 50000], ['B', 20000]]))).toBe(90000);
  });
});
