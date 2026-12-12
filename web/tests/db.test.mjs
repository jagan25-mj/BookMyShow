// Booking rules, run against the real database functions.
// Usage: node --env-file=.env.local --test tests/db.test.mjs
// Uses two throwaway users and one show; everything it writes is removed afterwards.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import pg from 'pg';

const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
const a = new pg.Client({ connectionString: url });
const b = new pg.Client({ connectionString: url });
const alice = randomUUID();
const bob = randomUUID();
let event;

const errorOf = (p) => p.then(() => null, (e) => e.message);
const status = async (seats) =>
  (await a.query('select seat_index, status from event_seat_inventory where event_id = $1 and seat_index = any($2) order by 1', [event, seats])).rows.map((r) => r.status);

before(async () => {
  await a.connect();
  await b.connect();
  for (const [id, email] of [[alice, 'alice.test@example.com'], [bob, 'bob.test@example.com']]) {
    await a.query('insert into profiles (user_id, email) values ($1, $2)', [id, email]);
  }
  event = (await a.query(`select id from events where category_slug = 'movies' and status = 'on_sale' and starts_at > now() order by starts_at desc limit 1`)).rows[0].id;
});

after(async () => {
  const users = [alice, bob];
  const bookings = (await a.query('select id from bookings where user_id = any($1)', [users])).rows.map((r) => r.id);
  await a.query(`update event_seat_inventory set status = 'available', hold_id = null, held_until = null, booking_id = null
                 where booking_id = any($1) or hold_id in (select id from seat_reservations where user_id = any($2))`, [bookings, users]);
  await a.query('delete from tickets where booking_id = any($1)', [bookings]);
  await a.query('delete from booking_seats where booking_id = any($1)', [bookings]);
  await a.query('delete from bookings where id = any($1)', [bookings]);
  await a.query('delete from seat_reservations where user_id = any($1)', [users]);
  await a.query('delete from notifications where user_id = any($1)', [users]);
  await a.query('delete from audit_log where actor_id = any($1)', [users]);
  await a.query('delete from profiles where user_id = any($1)', [users]);
  await a.query(`update events set status = 'on_sale' where id = $1 and status = 'sold_out'`, [event]);
  await a.end();
  await b.end();
});

test('a hold takes all the seats or none', async () => {
  const { rows } = await a.query('select * from hold_seats($1, $2, $3)', [alice, event, [10, 11, 12]]);
  assert.equal(rows.length, 1);
  assert.deepEqual(await status([10, 11, 12]), ['held', 'held', 'held']);
  // Bob wants 12 (held by Alice) and 13 (free): he gets neither.
  assert.equal(await errorOf(b.query('select * from hold_seats($1, $2, $3)', [bob, event, [12, 13]])), 'SEAT_UNAVAILABLE');
  assert.deepEqual(await status([13]), ['available']);
});

test('two people racing for the same seats: exactly one wins', async () => {
  const seats = [40, 41];
  const results = await Promise.all([
    errorOf(a.query('select * from hold_seats($1, $2, $3)', [alice, event, seats])),
    errorOf(b.query('select * from hold_seats($1, $2, $3)', [bob, event, seats])),
  ]);
  assert.equal(results.filter((r) => r === null).length, 1, `results: ${results}`);
  assert.equal(results.filter((r) => r === 'SEAT_UNAVAILABLE').length, 1);
  assert.deepEqual(await status(seats), ['held', 'held']);
});

test('a new hold gives back the same user’s previous hold for that show', async () => {
  // Alice holds 40-41 or 10-12 from the tests above; a new hold releases it.
  await a.query('select * from hold_seats($1, $2, $3)', [alice, event, [60]]);
  const held = (await a.query(`select count(*)::int as n from seat_reservations where user_id = $1 and event_id = $2 and status = 'active'`, [alice, event])).rows[0].n;
  assert.equal(held, 1);
  assert.deepEqual(await status([10, 11, 12]), ['available', 'available', 'available']);
});

test('only the holder can confirm, and confirming books the seats and issues tickets', async () => {
  const hold = (await a.query('select * from hold_seats($1, $2, $3)', [alice, event, [70, 71]])).rows[0].hold_id;
  assert.equal(await errorOf(b.query('select confirm_booking($1, $2)', [bob, hold])), 'HOLD_NOT_FOUND');
  const ref = (await a.query('select confirm_booking($1, $2, $3) as ref', [alice, hold, 'WELCOME10'])).rows[0].ref;
  assert.match(ref, /^GS-[0-9A-F]{8}$/);
  assert.deepEqual(await status([70, 71]), ['booked', 'booked']);
  const booking = (await a.query('select * from bookings where ref = $1', [ref])).rows[0];
  assert.equal(booking.payment, 'not_required');
  assert.ok(Number(booking.discount_paise) > 0, 'promo applied');
  assert.equal(Number(booking.total_paise), Number(booking.seats_paise) + Number(booking.fees_paise) + Number(booking.tax_paise) - Number(booking.discount_paise));
  const tickets = (await a.query('select code from tickets where booking_id = $1', [booking.id])).rows;
  assert.equal(tickets.length, 2);
  // A confirmed hold can't be confirmed twice.
  assert.equal(await errorOf(a.query('select confirm_booking($1, $2)', [alice, hold])), 'HOLD_EXPIRED');

  // Check-in: accepted once, then "already used".
  const first = (await b.query('select * from check_in($1, $2)', [bob, tickets[0].code])).rows[0];
  const again = (await b.query('select * from check_in($1, $2)', [bob, tickets[0].code])).rows[0];
  assert.equal(first.result, 'ok');
  assert.equal(again.result, 'already_used');
  assert.equal((await b.query('select * from check_in($1, $2)', [bob, 'nope'])).rows[0].result, 'not_found');
});

test('an expired hold frees its seats and cannot be confirmed', async () => {
  const hold = (await b.query('select * from hold_seats($1, $2, $3)', [bob, event, [80]])).rows[0].hold_id;
  await a.query(`update seat_reservations set expires_at = now() - interval '1 second' where id = $1`, [hold]);
  assert.equal(await errorOf(b.query('select confirm_booking($1, $2)', [bob, hold])), 'HOLD_EXPIRED');
  await a.query('select expire_holds($1)', [event]);
  assert.deepEqual(await status([80]), ['available']);
});

test('booked seats cannot be held, and cancelling puts them back on sale', async () => {
  assert.equal(await errorOf(b.query('select * from hold_seats($1, $2, $3)', [bob, event, [70]])), 'SEAT_UNAVAILABLE');
  const ref = (await a.query('select ref from bookings where user_id = $1', [alice])).rows[0].ref;
  assert.equal(await errorOf(b.query('select cancel_booking($1, $2)', [bob, ref])), 'BOOKING_NOT_FOUND');
  await a.query('select cancel_booking($1, $2, true)', [alice, ref]);
  assert.deepEqual(await status([70, 71]), ['available', 'available']);
});

test('limits: seat count and shows not on sale', async () => {
  const many = Array.from({ length: 11 }, (_, i) => 100 + i);
  assert.equal(await errorOf(a.query('select * from hold_seats($1, $2, $3)', [alice, event, many])), 'BAD_SEAT_COUNT');
  assert.equal(await errorOf(a.query('select * from hold_seats($1, $2, $3)', [alice, randomUUID(), [1]])), 'NOT_ON_SALE');
});
