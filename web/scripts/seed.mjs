// Seeds venues, seat maps, movies, events and shows. Everything is fictional.
// Usage: node --env-file=.env.local scripts/seed.mjs [--reset]
// The seat maps come from public/engine/data/venues (npm run build:embed in the repo root).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';

const root = join(import.meta.dirname, '..', 'public', 'engine', 'data', 'venues');
const client = new pg.Client({ connectionString: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL });
await client.connect();
const q = (sql, params) => client.query(sql, params);
const one = async (sql, params) => (await q(sql, params)).rows[0];

if ((await one('select count(*)::int as n from events')).n > 0) {
  if (!process.argv.includes('--reset')) {
    console.log('Already seeded. Pass --reset to wipe the demo data and seed again.');
    process.exit(0);
  }
  await q(`truncate tickets, booking_seats, bookings, seat_reservations, event_seat_inventory, event_pricing,
           events, movies, stadium_seats, stadium_sections, stadiums, venues, cities, event_categories,
           organizer_members, organizers, promotions, notifications, audit_log cascade`);
}

const ZONE = { sideline: 'Sideline', end: 'End', corner: 'Corner' };
const SIDE = { N: 'North', S: 'South', E: 'East', W: 'West', NE: 'North-east', NW: 'North-west', SE: 'South-east', SW: 'South-west' };

/** Loads an engine venue into stadiums / sections / seats. */
async function addStadium(venueId, engineVenue, name, sport) {
  const data = JSON.parse(readFileSync(join(root, engineVenue, 'stadium.json'), 'utf8'));
  const tickets = JSON.parse(readFileSync(join(root, engineVenue, 'tickets.json'), 'utf8'));
  const tierName = (id) => data.tiers?.find((t) => t.id === id)?.name ?? data.shell?.stands.flatMap((s) => s?.tiers ?? []).find((t) => t.id === id)?.name ?? `Tier ${id}`;
  const total = data.sections.reduce((n, s) => n + s.rows.reduce((m, r) => m + r.seats.length, 0), 0);
  const { id } = await one(
    'insert into stadiums (venue_id, name, sport, engine_venue, seat_count) values ($1,$2,$3,$4,$5) returning id',
    [venueId, name, sport, engineVenue, total],
  );
  let index = 0;
  const seats = { stadium: [], idx: [], sec: [], row: [], inRow: [], label: [], num: [], code: [] };
  const flush = async () => {
    if (!seats.idx.length) return;
    await q(
      `insert into stadium_seats (stadium_id, seat_index, section_index, row_index, seat_in_row, row_label, seat_number, seat_code)
       select $1, * from unnest($2::int[], $3::int[], $4::smallint[], $5::smallint[], $6::text[], $7::smallint[], $8::text[])`,
      [id, seats.idx, seats.sec, seats.row, seats.inRow, seats.label, seats.num, seats.code],
    );
    for (const k of Object.keys(seats)) seats[k] = [];
  };
  for (const [si, s] of data.sections.entries()) {
    const count = s.rows.reduce((m, r) => m + r.seats.length, 0);
    const label = sport === 'cinema' ? `${['Left', 'Centre', 'Right'][si] ?? 'Block ' + s.id} block` : `${tierName(s.tier)} tier · ${ZONE[s.zone]} ${SIDE[s.side]}`;
    await q(
      `insert into stadium_sections (stadium_id, section_index, code, name, tier, price_category, seat_count, first_seat)
       values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [id, si, s.id, label, s.tier, tickets.sections[s.id].category, count, index],
    );
    for (const [ri, r] of s.rows.entries()) {
      for (const [ki, seat] of r.seats.entries()) {
        seats.idx.push(index++);
        seats.sec.push(si);
        seats.row.push(ri);
        seats.inRow.push(ki);
        seats.label.push(r.label ?? String(r.n));
        seats.num.push(seat[0]);
        seats.code.push(`S-${s.id}-R${String(r.n).padStart(2, '0')}-N${String(seat[0]).padStart(2, '0')}`);
      }
      if (seats.idx.length >= 8000) await flush();
    }
  }
  await flush();
  console.log(`  ${name}: ${data.sections.length} sections, ${total} seats`);
  return id;
}

console.log('cities, categories, organizers');
await q(`insert into cities (slug, name, state, is_popular) values
  ('bengaluru','Bengaluru','Karnataka',true), ('mumbai','Mumbai','Maharashtra',true),
  ('hyderabad','Hyderabad','Telangana',true), ('chennai','Chennai','Tamil Nadu',true),
  ('delhi-ncr','Delhi-NCR','Delhi',true)`);
await q(`insert into event_categories (slug, name, sort) values
  ('movies','Movies',0), ('cricket','Cricket',1), ('football','Football',2), ('basketball','Basketball',3),
  ('motorsport','Motorsport',4), ('concerts','Concerts',5)`);
const house = await one(`insert into organizers (name, slug, contact_email) values ('Grandstand Live','grandstand-live','events@example.com') returning id`);
const cinemaCo = await one(`insert into organizers (name, slug, contact_email) values ('Grandstand Cinemas','grandstand-cinemas','cinemas@example.com') returning id`);

console.log('venues and seat maps');
const venue = async (city, name, slug, address) =>
  (await one('insert into venues (city_slug, name, slug, address) values ($1,$2,$3,$4) returning id', [city, name, slug, address])).id;
const arena = await addStadium(await venue('mumbai', 'Harbourline Arena', 'harbourline-arena', 'Eastern Freeway, Mumbai'), 'default', 'Harbourline Arena', 'football');
const cricket = await addStadium(await venue('bengaluru', 'Riverside Cricket Ground', 'riverside-cricket-ground', 'Outer Ring Road, Bengaluru'), 'cricket', 'Riverside Cricket Ground', 'cricket');
const hoops = await addStadium(await venue('hyderabad', 'Skyline Indoor Arena', 'skyline-indoor-arena', 'HITEC City, Hyderabad'), 'basketball', 'Skyline Indoor Arena', 'basketball');
const circuit = await addStadium(await venue('chennai', 'Coromandel Circuit', 'coromandel-circuit', 'East Coast Road, Chennai'), 'f1', 'Coromandel Circuit · Main Grandstand', 'f1');
const screens = [];
for (const [city, name, slug, area] of [
  ['bengaluru', 'Grandstand Cinemas: Indiranagar', 'gc-indiranagar', '100 Feet Road, Indiranagar'],
  ['bengaluru', 'Grandstand Cinemas: Whitefield', 'gc-whitefield', 'ITPL Main Road, Whitefield'],
  ['mumbai', 'Grandstand Cinemas: Bandra', 'gc-bandra', 'Linking Road, Bandra West'],
  ['hyderabad', 'Grandstand Cinemas: Gachibowli', 'gc-gachibowli', 'Old Mumbai Highway, Gachibowli'],
]) {
  const v = await venue(city, name, slug, area);
  screens.push({ city, id: await addStadium(v, 'cinema', 'Screen 1', 'cinema') });
}

const pricing = async (eventId, rows) => {
  for (const [cat, label, rupees, fee] of rows) {
    await q('insert into event_pricing (event_id, price_category, label, price_paise, fee_paise) values ($1,$2,$3,$4,$5)', [eventId, cat, label, rupees * 100, fee * 100]);
  }
};
const SPORT_PRICES = (a, b, c, d) => [['A', 'VIP', a, 60], ['B', 'Premium', b, 40], ['C', 'Standard', c, 30], ['D', 'Value', d, 20]];
const CINEMA_PRICES = (a, b) => [['A', 'Recliner', a, 30], ['B', 'Prime', b, 25], ['C', 'Classic', b - 60, 20], ['D', 'Classic', b - 60, 20]];

async function event(e) {
  const row = await one(
    `insert into events (organizer_id, category_slug, stadium_id, title, slug, tagline, description, starts_at, duration_min,
       language, age_limit, status, is_featured, hero_hue, movie_id, format)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'on_sale',$12,$13,$14,$15) returning id`,
    [e.org ?? house.id, e.category, e.stadium, e.title, e.slug, e.tagline ?? null, e.description ?? null, e.startsAt, e.duration ?? 180,
     e.language ?? null, e.age ?? null, e.featured ?? false, e.hue ?? 210, e.movie ?? null, e.format ?? null],
  );
  await pricing(row.id, e.prices);
  const n = (await one('select open_event_inventory($1) as n', [row.id])).n;
  return { id: row.id, n };
}

console.log('sports events and concerts');
const sports = [
  { category: 'cricket', stadium: cricket, title: 'Bengaluru Blazers vs Chennai Chargers', slug: 'blazers-vs-chargers-t20', tagline: 'T20 league · Match 14', startsAt: '2026-12-20T14:00:00Z', duration: 210, featured: true, hue: 20, prices: SPORT_PRICES(4500, 2500, 1200, 600),
    description: 'A floodlit T20 night at the Riverside: the Blazers defend their home record against the league leaders.' },
  { category: 'cricket', stadium: cricket, title: 'Women’s T20 Final', slug: 'womens-t20-final', tagline: 'Final · Riverside Cricket Ground', startsAt: '2027-01-10T09:30:00Z', duration: 210, hue: 330, prices: SPORT_PRICES(3000, 1800, 900, 400),
    description: 'The two best sides of the season meet for the trophy.' },
  { category: 'football', stadium: arena, title: 'Mumbai Mariners vs Goa Gulls', slug: 'mariners-vs-gulls', tagline: 'Super League · Matchday 9', startsAt: '2026-12-27T13:30:00Z', duration: 120, featured: true, hue: 200, prices: SPORT_PRICES(3500, 1800, 900, 450),
    description: 'Harbourline’s biggest crowd of the season expected for the west-coast derby.' },
  { category: 'basketball', stadium: hoops, title: 'Hyderabad Hawks vs Delhi Dynamos', slug: 'hawks-vs-dynamos', tagline: 'Pro Basketball League', startsAt: '2026-12-19T14:00:00Z', duration: 150, featured: true, hue: 280, prices: SPORT_PRICES(5000, 2800, 1500, 700),
    description: 'Courtside seats four metres from the action.' },
  { category: 'basketball', stadium: hoops, title: 'All-Star Night', slug: 'all-star-night', tagline: 'Skills challenge · Three-point contest', startsAt: '2027-01-17T13:00:00Z', duration: 180, hue: 45, prices: SPORT_PRICES(6000, 3200, 1600, 800) },
  { category: 'motorsport', stadium: circuit, title: 'Coromandel Grand Prix', slug: 'coromandel-grand-prix', tagline: 'Race day · Main Grandstand', startsAt: '2027-02-07T09:30:00Z', duration: 240, featured: true, hue: 0, prices: SPORT_PRICES(18000, 12000, 8000, 5000),
    description: 'Lights out on the start/finish straight, right in front of the pit garages.' },
  { category: 'concerts', stadium: arena, title: 'Monsoon Frequencies Live', slug: 'monsoon-frequencies-live', tagline: 'Stadium tour · One night only', startsAt: '2027-01-24T13:30:00Z', duration: 210, featured: true, hue: 300, age: 16, prices: SPORT_PRICES(7500, 4500, 2500, 1200),
    description: 'An indie-electronic headline show with a full stage set at Harbourline Arena.' },
];
for (const e of sports) console.log(`  ${e.title}: ${(await event(e)).n} seats on sale`);

console.log('movies and shows');
const films = [
  { slug: 'monsoon-signal', title: 'Monsoon Signal', tagline: 'One radio. One storm. One night to get home.', cert: 'UA13+', runtime: 142, genres: ['Thriller', 'Drama'], langs: ['Hindi', 'English'], formats: ['2D', 'IMAX 2D'], release: '2026-12-05', rating: 86, hue: 210, featured: true,
    synopsis: 'A night-shift radio operator in a flooded coastal town becomes the only link between a stranded school bus and the rescue teams.' },
  { slug: 'the-last-over', title: 'The Last Over', tagline: 'Six balls. Twelve runs. A whole town watching.', cert: 'U', runtime: 151, genres: ['Sports', 'Drama'], langs: ['Hindi', 'Tamil', 'Telugu'], formats: ['2D'], release: '2026-11-28', rating: 91, hue: 25, featured: true,
    synopsis: 'A retired fast bowler coaches a village team through its first state tournament.' },
  { slug: 'orbit-nine', title: 'Orbit Nine', tagline: 'The station went quiet nine days ago.', cert: 'UA', runtime: 128, genres: ['Sci-Fi', 'Adventure'], langs: ['English', 'Hindi'], formats: ['2D', '3D', 'IMAX 3D'], release: '2026-12-11', rating: 82, hue: 250, featured: true,
    synopsis: 'Two engineers are sent to restart a silent research station before its orbit decays.' },
  { slug: 'kaveri-nights', title: 'Kaveri Nights', tagline: 'Every family has one wedding it never forgets.', cert: 'U', runtime: 136, genres: ['Romance', 'Comedy'], langs: ['Kannada', 'Tamil'], formats: ['2D'], release: '2026-12-04', rating: 79, hue: 340,
    synopsis: 'A wedding planner has five days, three families and one river cruise to make a marriage happen.' },
  { slug: 'laugh-riot-express', title: 'Laugh Riot Express', tagline: 'Next stop: total chaos.', cert: 'UA', runtime: 118, genres: ['Comedy'], langs: ['Hindi'], formats: ['2D'], release: '2026-11-21', rating: 74, hue: 50,
    synopsis: 'A stand-up comic talks his way onto the wrong overnight train.' },
  { slug: 'shadow-of-the-ghats', title: 'Shadow of the Ghats', tagline: 'The forest remembers.', cert: 'A', runtime: 133, genres: ['Horror', 'Mystery'], langs: ['Telugu', 'Malayalam', 'Hindi'], formats: ['2D'], release: '2026-12-11', rating: 77, hue: 140,
    synopsis: 'A documentary crew follows a trail of disappearances into the Western Ghats.' },
];
const movieIds = {};
for (const f of films) {
  movieIds[f.slug] = (
    await one(
      `insert into movies (slug, title, tagline, synopsis, certificate, runtime_min, genres, languages, formats, release_date, rating_x10, poster_hue, is_featured)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id`,
      [f.slug, f.title, f.tagline, f.synopsis, f.cert, f.runtime, f.genres, f.langs, f.formats, f.release, f.rating, f.hue, f.featured ?? false],
    )
  ).id;
}
// Each screen plays a rotation of films over the next five days. Times are IST, stored as UTC.
const SLOTS = ['10:00', '13:30', '17:00', '20:45'];
let shows = 0;
for (let day = 1; day <= 5; day++) {
  const date = new Date(Date.UTC(2026, 11, 12 + day));
  for (const [si, screen] of screens.entries()) {
    for (const [ti, time] of SLOTS.entries()) {
      const film = films[(si + ti + day) % films.length];
      const [h, m] = time.split(':').map(Number);
      const startsAt = new Date(date.getTime() + ((h - 5) * 60 + (m - 30)) * 60000);
      const format = film.formats[(ti + day) % film.formats.length];
      const language = film.langs[(si + day) % film.langs.length];
      const premium = format.includes('IMAX') ? 220 : format === '3D' ? 80 : 0;
      await event({
        org: cinemaCo.id, category: 'movies', stadium: screen.id, movie: movieIds[film.slug], format, language,
        title: film.title, slug: `${film.slug}-${screen.city}-${si}-${date.toISOString().slice(5, 10)}-${time.replace(':', '')}`,
        startsAt: startsAt.toISOString(), duration: film.runtime + 15, hue: film.hue, age: film.cert === 'A' ? 18 : null,
        prices: CINEMA_PRICES(450 + premium, 260 + premium),
      });
      shows++;
    }
  }
}
console.log(`  ${films.length} movies, ${shows} shows`);

await q(`insert into promotions (code, title, percent_off, max_off_paise, min_order_paise, starts_at, ends_at)
  values ('WELCOME10', '10% off your first booking, up to ₹150', 10, 15000, 30000, now(), now() + interval '90 days')`);
const totals = await one(`select (select count(*) from stadium_seats)::int as seats, (select count(*) from event_seat_inventory)::int as inventory,
  pg_size_pretty(pg_database_size(current_database())) as size`);
console.log(`done: ${totals.seats} seats in seat maps, ${totals.inventory} event seats, database ${totals.size}`);
await client.end();
