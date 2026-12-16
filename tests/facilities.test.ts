import { describe, expect, it } from 'vitest';
import { stadiumConfigs } from '../src/config/index.ts';
import { describeFacilities, findFacilities, nearestFacility } from '../src/data/facilities.ts';
import { foodRef, foodTotal, DELIVERY_FEE, deliveryTimes, menuFor } from '../src/data/food.ts';
import { generateStadium } from '../src/data/generateStadium.ts';
import { Stadium } from '../src/data/loadData.ts';
import type { Sport } from '../src/data/types.ts';

describe.each(Object.keys(stadiumConfigs))('facilities at %s', (name) => {
  const data = generateStadium(stadiumConfigs[name]);
  const stadium = new Stadium(data);
  const list = findFacilities(data);

  it('include gates, washrooms and a car park, with unique names', () => {
    for (const kind of ['gate', 'washroom', 'parking'] as const) expect(list.some((f) => f.kind === kind)).toBe(true);
    expect(new Set(list.map((f) => f.name)).size).toBe(list.length);
  });

  it('put gates outside the seats and car parks beyond their gates', () => {
    // Gates are in the outer wall: no seat is right next to one.
    const seats = data.sections.flatMap((s) => s.rows.flatMap((r) => r.seats));
    for (const g of list.filter((f) => f.kind === 'gate')) {
      // reduce, not Math.min(...): the biggest real stadium has 132,000 seats, too many arguments for a call.
      const closest = seats.reduce((m, t) => Math.min(m, Math.hypot(t[1] - g.x, t[3] - g.z)), Infinity);
      expect(closest).toBeGreaterThan(1);
    }
    for (const p of list.filter((f) => f.kind === 'parking')) expect(p.size![0] * p.size![1]).toBeGreaterThan(1000);
    // Each car park lies beyond the gate it leads to.
    for (const p of list.filter((f) => f.kind === 'parking')) {
      const gate = list.find((f) => f.name === p.gate)!;
      expect(Math.hypot(p.x, p.z)).toBeGreaterThan(Math.hypot(gate.x, gate.z) + 20);
    }
  });

  it('describe an entrance, an exit, washrooms and parking for every seat', () => {
    const rows = describeFacilities(list, stadium.eye({ section: 0, row: 0, seat: 0 }));
    expect(rows.map(([label]) => label)).toEqual(['Entrance', 'Nearest exit', 'Washrooms', 'Parking']);
    for (const [, text] of rows) expect(text).toMatch(/\d+ m$/);
  });
});

describe('nearest facility', () => {
  it('picks the closest of a kind', () => {
    const list = [
      { kind: 'gate' as const, name: 'Gate A', x: 100, y: 0, z: 0 },
      { kind: 'gate' as const, name: 'Gate B', x: -20, y: 0, z: 0 },
      { kind: 'washroom' as const, name: 'Washrooms 1', x: 1, y: 0, z: 0 },
    ];
    expect(nearestFacility(list, 'gate', [0, 0, 0])!.facility.name).toBe('Gate B');
    expect(nearestFacility(list, 'exit', [0, 0, 0])).toBeNull();
  });
});

describe('food to your seat', () => {
  it('has a menu and delivery times for every sport', () => {
    for (const sport of ['football', 'cricket', 'basketball', 'f1'] as Sport[]) {
      const menu = menuFor(sport);
      expect(new Set(menu.map((m) => m.id)).size).toBe(menu.length);
      for (const m of menu) expect(Number.isInteger(m.price)).toBe(true);
      expect(deliveryTimes(sport)[0]).toBe('As soon as possible');
    }
  });

  it('adds the delivery fee only when something is ordered', () => {
    const [a, b] = menuFor('football');
    expect(foodTotal([])).toBe(0);
    expect(foodTotal([{ item: a, qty: 2 }, { item: b, qty: 1 }])).toBe(a.price * 2 + b.price + DELIVERY_FEE);
  });

  it('makes readable order references', () => {
    expect(foodRef()).toMatch(/^FD-[A-HJ-NP-Z2-9]{6}$/);
  });
});
