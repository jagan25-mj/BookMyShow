import { describe, expect, it } from 'vitest';
import { stadiumConfigs } from '../src/config/index.ts';
import { generateStadium } from '../src/data/generateStadium.ts';
import { generateTickets } from '../src/data/generateTickets.ts';
import { Stadium } from '../src/data/loadData.ts';
import { Tickets } from '../src/data/tickets.ts';
import { findVipBoxes, sellBox, VipBoxes } from '../src/data/vipBoxes.ts';

function venue(name: string) {
  const data = generateStadium(stadiumConfigs[name]);
  const stadium = new Stadium(data);
  const tickets = new Tickets(generateTickets(data), stadium);
  const vip = new VipBoxes(findVipBoxes(stadium, tickets));
  return { stadium, tickets, vip };
}

describe.each(Object.keys(stadiumConfigs))('VIP boxes at %s', (name) => {
  const { stadium, tickets, vip } = venue(name);

  it('exist, on the main stand, with some still free', () => {
    // One box per block of the main stand: a small cinema hall has only three blocks.
    expect(vip.boxes.length).toBeGreaterThanOrEqual(Math.min(4, stadium.sections.length));
    expect(new Set(vip.boxes.map((b) => stadium.sections[b.section].side)).size).toBe(1);
    expect(vip.nearestFree()).not.toBeNull();
  });

  it('do not overlap, and every box seat maps back to its box', () => {
    const seen = new Set<string>();
    for (const box of vip.boxes) {
      expect(box.guests).toBeGreaterThan(0);
      for (const r of box.rows) {
        for (let k = r.from; k < r.to; k++) {
          const ref = { section: box.section, row: r.row, seat: k };
          const id = stadium.id(ref);
          expect(seen.has(id)).toBe(false);
          seen.add(id);
          expect(vip.boxOf(ref)).toBe(box);
        }
      }
      expect(vip.boxOf(box.view)).toBe(box);
    }
  });

  it('sell their seats whole: all sold or all free', () => {
    for (const box of vip.boxes) {
      for (const r of box.rows) {
        for (let k = r.from; k < r.to; k++) expect(tickets.isSold({ section: box.section, row: r.row, seat: k })).toBe(box.sold);
      }
    }
  });

  it('step only to free boxes', () => {
    const free = vip.nearestFree()!;
    for (const dir of [1, -1] as const) expect(vip.step(free, dir).sold).toBe(false);
  });
});

describe('selling a box', () => {
  it('marks the box and its seats sold and updates the free count', () => {
    const { stadium, tickets, vip } = venue('default');
    const box = vip.nearestFree()!;
    const before = tickets.available(box.section);
    sellBox(stadium, tickets, box);
    expect(box.sold).toBe(true);
    expect(tickets.isSold(box.view)).toBe(true);
    expect(tickets.available(box.section)).toBe(before - box.guests);
  });
});
