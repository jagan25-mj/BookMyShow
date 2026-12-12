import type { Sport } from './types';

/** Something on the at-seat menu. Prices in whole euros (the price format shows no cents). */
export interface MenuItem {
  id: string;
  name: string;
  note: string;
  price: number;
  group: 'Food' | 'Drinks';
}

/** A paid food order, brought to the seat (or box) of one of the session's bookings. */
export interface FoodOrder {
  ref: string;
  /** Index into AppState.orders of the booking it goes to. */
  booking: number;
  lines: Array<{ item: MenuItem; qty: number }>;
  /** When it is brought, e.g. "Half-time". */
  when: string;
  total: number;
  placedAt: number;
}

/** Delivery charge per order. */
export const DELIVERY_FEE = 2;
/** Most of one item in one order. */
export const MAX_QTY = 10;

const COMMON: MenuItem[] = [
  { id: 'hotdog', name: 'Hot dog', note: 'Grilled sausage, onions, mustard', price: 6, group: 'Food' },
  { id: 'burger', name: 'Cheeseburger', note: 'Beef or plant-based', price: 9, group: 'Food' },
  { id: 'fries', name: 'Fries', note: 'Salted, with ketchup', price: 4, group: 'Food' },
  { id: 'nachos', name: 'Nachos', note: 'Cheese sauce and jalapeños', price: 7, group: 'Food' },
  { id: 'pizza', name: 'Pizza slice', note: 'Margherita or pepperoni', price: 6, group: 'Food' },
  { id: 'water', name: 'Still water', note: '500 ml', price: 3, group: 'Drinks' },
  { id: 'soda', name: 'Soft drink', note: 'Cola, lemonade or orange, 500 ml', price: 4, group: 'Drinks' },
  { id: 'coffee', name: 'Coffee', note: 'Black or white', price: 4, group: 'Drinks' },
  { id: 'beer', name: 'Beer', note: 'Lager, 500 ml (ID may be checked)', price: 7, group: 'Drinks' },
];

/** One house special per sport, and when an order can be brought. */
const BY_SPORT: Record<Sport, { special: MenuItem; times: string[] }> = {
  football: {
    special: { id: 'pie', name: 'Steak pie', note: 'A matchday classic, with gravy', price: 7, group: 'Food' },
    times: ['As soon as possible', 'Before kick-off', 'Half-time'],
  },
  cricket: {
    special: { id: 'samosa', name: 'Samosa chaat', note: 'Two samosas, chickpeas, chutneys', price: 7, group: 'Food' },
    times: ['As soon as possible', 'Lunch interval', 'Tea interval', 'Drinks break'],
  },
  basketball: {
    special: { id: 'wings', name: 'Chicken wings', note: 'Eight wings, buffalo or BBQ', price: 10, group: 'Food' },
    times: ['As soon as possible', 'Before tip-off', 'Half-time'],
  },
  f1: {
    special: { id: 'panini', name: 'Pit-stop panini', note: 'Ham and cheese or mozzarella and tomato', price: 8, group: 'Food' },
    times: ['As soon as possible', 'Before the race', 'After the race'],
  },
  cinema: {
    special: { id: 'popcorn', name: 'Large popcorn', note: 'Salted or caramel', price: 6, group: 'Food' },
    times: ['As soon as possible', 'Before the film', 'At the interval'],
  },
};

export function menuFor(sport: Sport): MenuItem[] {
  return [BY_SPORT[sport].special, ...COMMON];
}

export function deliveryTimes(sport: Sport): string[] {
  return BY_SPORT[sport].times;
}

/** Sum of the lines plus delivery, in euros. */
export function foodTotal(lines: ReadonlyArray<{ item: MenuItem; qty: number }>): number {
  const items = lines.reduce((n, l) => n + l.item.price * l.qty, 0);
  return items > 0 ? items + DELIVERY_FEE : 0;
}

/** Food order reference, e.g. "FD-7KQ2M9". */
export function foodRef(rand: () => number = Math.random): string {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = 'FD-';
  for (let i = 0; i < 6; i++) s += abc[Math.floor(rand() * abc.length)];
  return s;
}
