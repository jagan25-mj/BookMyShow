import { cookies } from "next/headers";
import { sql } from "@/lib/db";
import { syncCatalog } from "@/lib/live/catalog";
import { memo } from "@/lib/memo";

export const DEFAULT_CITY = "bengaluru";

export interface City {
  slug: string;
  name: string;
  state?: string | null;
  lat?: number | null;
  lon?: number | null;
}

async function citiesDb(): Promise<City[]> {
  await syncCatalog();
  return (await sql`select slug, name, state, lat, lon from cities order by is_popular desc, name`) as City[];
}

/** The city the visitor picked (cookie), or the default. */
export async function currentCity(): Promise<City> {
  const slug = (await cookies()).get("city")?.value ?? DEFAULT_CITY;
  const all = await cities();
  return all.find((c) => c.slug === slug) ?? all.find((c) => c.slug === DEFAULT_CITY) ?? all[0];
}

export interface MovieCard {
  id: string;
  slug: string;
  title: string;
  tagline: string | null;
  certificate: string;
  runtime_min: number | null;
  genres: string[];
  languages: string[];
  formats: string[];
  rating_x10: number | null;
  poster_hue: number;
  release_date: string;
  is_featured: boolean;
  /** TMDB poster, when the film came from TMDB. */
  poster_url?: string | null;
  backdrop_url?: string | null;
  source?: string;
  shows?: number;
}

async function moviesNowShowingDb(city: string, filters: { language?: string; genre?: string } = {}): Promise<MovieCard[]> {
  return (await sql`
    select m.id, m.slug, m.title, m.tagline, m.certificate, m.runtime_min, m.genres, m.languages, m.formats,
           m.rating_x10, m.poster_hue, m.release_date::text, m.is_featured, m.poster_url, m.backdrop_url, m.source,
           count(e.id)::int as shows
      from movies m
      join events e on e.movie_id = m.id and e.status = 'on_sale' and e.starts_at > now()
      join stadiums s on s.id = e.stadium_id
      join venues v on v.id = s.venue_id
     where v.city_slug = ${city} and not v.is_demo
       and (${filters.language ?? null}::text is null or e.language = ${filters.language ?? null})
       and (${filters.genre ?? null}::text is null or ${filters.genre ?? null} = any (m.genres))
     group by m.id
     order by m.is_featured desc, m.popularity desc nulls last, m.rating_x10 desc nulls last`) as MovieCard[];
}

async function movieDb(slug: string): Promise<(MovieCard & { synopsis: string | null }) | null> {
  const rows = await sql`select *, release_date::text from movies where slug = ${slug}`;
  return (rows[0] as MovieCard & { synopsis: string | null }) ?? null;
}

export interface Showtime {
  id: string;
  starts_at: string;
  format: string | null;
  language: string | null;
  venue_name: string;
  venue_slug: string;
  address: string | null;
  screen: string;
  free: number;
  total: number;
  min_price: number;
  /** 'sample' for a generated schedule, 'organizer' for one the cinema added. */
  source: string;
  is_approximate: boolean;
}

async function showtimesDb(movieId: string, city: string): Promise<Showtime[]> {
  return (await sql`
    select e.id, e.starts_at, e.format, e.language, v.name as venue_name, v.slug as venue_slug, v.address, s.name as screen,
           event_free_seats(e.id) as free, s.seat_count as total, e.source, s.is_approximate,
           (select min(price_paise) from event_pricing p where p.event_id = e.id)::int as min_price
      from events e
      join stadiums s on s.id = e.stadium_id
      join venues v on v.id = s.venue_id
     where e.movie_id = ${movieId} and v.city_slug = ${city} and not v.is_demo and e.status in ('on_sale', 'sold_out') and e.starts_at > now()
     order by e.starts_at, v.name`) as Showtime[];
}

export interface EventCard {
  id: string;
  slug: string;
  title: string;
  tagline: string | null;
  category_slug: string;
  category: string;
  starts_at: string;
  venue_name: string;
  city: string;
  hero_hue: number;
  is_featured: boolean;
  min_price: number;
  status: string;
  source?: string;
  competition?: string | null;
}

/** Sports, concerts and other live events (not film shows). City null: every city. */
export type When = "today" | "weekend" | "week" | "month";

/** Start and end of a "when" filter, in India time. */
function window(when?: When): [string | null, string | null] {
  if (!when) return [null, null];
  const ist = new Date(Date.now() + 5.5 * 3600_000);
  const day = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - 5.5 * 3600_000; // IST midnight, as UTC
  const D = 86_400_000;
  const iso = (t: number) => new Date(t).toISOString();
  if (when === "today") return [iso(Date.now()), iso(day + D)];
  if (when === "week") return [iso(Date.now()), iso(day + 7 * D)];
  if (when === "month") return [iso(Date.now()), iso(day + 30 * D)];
  const dow = ist.getUTCDay(); // 0 Sunday
  const sat = dow === 0 ? day - D : day + ((6 - dow) % 7) * D;
  return [iso(Math.max(Date.now(), sat)), iso(sat + 2 * D)];
}

async function liveEventsDb(city: string | null, category?: string, opts: { when?: When; maxPrice?: number } = {}): Promise<EventCard[]> {
  const [from, to] = window(opts.when);
  const max = opts.maxPrice ?? null;
  return (await sql`
    select e.id, e.slug, e.title, e.tagline, e.category_slug, c.name as category, e.starts_at, v.name as venue_name,
           ci.name as city, e.hero_hue, e.is_featured, e.status, e.source, e.competition,
           (select min(price_paise) from event_pricing p where p.event_id = e.id)::int as min_price
      from events e
      join event_categories c on c.slug = e.category_slug
      join stadiums s on s.id = e.stadium_id
      join venues v on v.id = s.venue_id
      join cities ci on ci.slug = v.city_slug
     where e.movie_id is null and e.status in ('on_sale', 'sold_out') and e.starts_at > now() and not v.is_demo
       and (${city}::text is null or v.city_slug = ${city})
       and (${category ?? null}::text is null or e.category_slug = ${category ?? null})
       and (${from}::timestamptz is null or e.starts_at >= ${from}::timestamptz)
       and (${to}::timestamptz is null or e.starts_at < ${to}::timestamptz)
       and (${max}::int is null or exists (select 1 from event_pricing p where p.event_id = e.id and p.price_paise <= ${max}::int))
     order by e.is_featured desc, e.starts_at`) as EventCard[];
}

export interface PriceRow {
  price_category: string;
  label: string;
  price_paise: number;
  fee_paise: number;
  free: number;
}

export interface EventDetail extends EventCard {
  description: string | null;
  duration_min: number;
  language: string | null;
  age_limit: number | null;
  address: string | null;
  stadium_name: string;
  sport: string;
  seat_count: number;
  max_per_order: number;
  format: string | null;
  movie_id: string | null;
  movie_slug: string | null;
  certificate: string | null;
  poster_url: string | null;
  home_team: string | null;
  away_team: string | null;
  is_approximate: boolean;
  capacity_published: number | null;
  layout_note: string | null;
  venue_slug: string;
  prices: PriceRow[];
}

async function detail(where: "id" | "slug", value: string): Promise<EventDetail | null> {
  const rows = await sql`
    select e.id, e.slug, e.title, e.tagline, e.description, e.category_slug, c.name as category, e.starts_at, e.duration_min,
           e.language, e.age_limit, e.hero_hue, e.is_featured, e.status, e.max_per_order, e.format, e.movie_id,
           m.slug as movie_slug, m.certificate, m.poster_url, e.source, e.competition, e.home_team, e.away_team,
           v.name as venue_name, v.slug as venue_slug, v.address, ci.name as city, s.name as stadium_name, s.sport, s.seat_count,
           s.is_approximate, s.capacity_published, s.layout_note,
           (select min(price_paise) from event_pricing p where p.event_id = e.id)::int as min_price
      from events e
      join event_categories c on c.slug = e.category_slug
      join stadiums s on s.id = e.stadium_id
      join venues v on v.id = s.venue_id
      join cities ci on ci.slug = v.city_slug
      left join movies m on m.id = e.movie_id
     where (${where} = 'id' and e.id::text = ${value}) or (${where} = 'slug' and e.slug = ${value})`;
  const e = rows[0] as EventDetail | undefined;
  if (!e) return null;
  e.prices = (await sql`
    select p.price_category, p.label, p.price_paise::int, p.fee_paise::int, f.free
      from event_pricing p
      join event_categories_free(${e.id}::uuid) f on f.price_category = p.price_category
     where p.event_id = ${e.id}
     order by p.price_paise desc`) as PriceRow[];
  return e;
}

export const eventBySlug = (slug: string) => memo(`event:slug:${slug}`, 10_000, () => detail("slug", slug));
export const eventById = (id: string) => (/^[0-9a-f-]{36}$/.test(id) ? memo(`event:id:${id}`, 10_000, () => detail("id", id)) : Promise.resolve(null));

/** What the 3D viewer needs: the seat map to load and each section's price category. */
async function seatMapDb(eventId: string) {
  const rows = await sql`
    select s.id as stadium_id, s.engine_venue, s.seat_count, array_agg(sec.price_category order by sec.section_index) as section_category
      from events e
      join stadiums s on s.id = e.stadium_id
      join stadium_sections sec on sec.stadium_id = s.id
     where e.id = ${eventId}
     group by s.id`;
  return rows[0] as { stadium_id: string; engine_venue: string; seat_count: number; section_category: string[] } | undefined;
}

/**
 * Where the viewer loads a seat map's 3D model: a template the engine build ships, or a hall
 * its cinema drew, built from the layout on request.
 */
export const stadiumUrl = (map: { stadium_id: string; engine_venue: string }) =>
  map.engine_venue === "custom" ? `/api/screens/${map.stadium_id}/model` : `/engine/data/venues/${map.engine_venue}/stadium.json`;

export interface SeatState {
  held: number[];
  booked: number[];
  blocked: number[];
  /** This user's active hold, if any. */
  mine: { holdId: string; seats: number[]; expiresAt: string } | null;
}

/** Every seat that isn't free, after letting go of holds that have run out. Never trusts the client. */
export async function seatState(eventId: string, userId: string | null): Promise<SeatState> {
  // Shows and matches get their seat inventory when someone first opens the seat map.
  await sql`select ensure_event_inventory(${eventId}::uuid)`;
  await sql`select expire_holds(${eventId}::uuid)`;
  const rows = (await sql`
    select i.seat_index, i.status, r.user_id = ${userId}::uuid as mine
      from event_seat_inventory i
      left join seat_reservations r on r.id = i.hold_id
     where i.event_id = ${eventId} and i.status <> 'available'`) as Array<{ seat_index: number; status: string; mine: boolean | null }>;
  const out: SeatState = { held: [], booked: [], blocked: [], mine: null };
  for (const r of rows) {
    if (r.status === "held" && !r.mine) out.held.push(r.seat_index);
    else if (r.status === "booked") out.booked.push(r.seat_index);
    else if (r.status === "blocked") out.blocked.push(r.seat_index);
  }
  if (userId) {
    const hold = (await sql`
      select id, seat_indexes, expires_at from seat_reservations
       where user_id = ${userId} and event_id = ${eventId} and status = 'active' and expires_at > now()`)[0];
    if (hold) out.mine = { holdId: hold.id, seats: hold.seat_indexes, expiresAt: new Date(hold.expires_at).toISOString() };
  }
  return out;
}

export interface BookingSummary {
  ref: string;
  status: string;
  payment: string;
  total_paise: number;
  created_at: string;
  title: string;
  starts_at: string;
  venue_name: string;
  city: string;
  seats: number;
  hero_hue: number;
  category_slug: string;
}

export async function myBookings(userId: string): Promise<BookingSummary[]> {
  return (await sql`
    select b.ref, b.status, b.payment, b.total_paise::int, b.created_at, e.title, e.starts_at, v.name as venue_name, ci.name as city,
           e.hero_hue, e.category_slug, (select count(*) from booking_seats bs where bs.booking_id = b.id)::int as seats
      from bookings b
      join events e on e.id = b.event_id
      join stadiums s on s.id = e.stadium_id
      join venues v on v.id = s.venue_id
      join cities ci on ci.slug = v.city_slug
     where b.user_id = ${userId}
     order by e.starts_at > now() desc, e.starts_at`) as BookingSummary[];
}

export interface BookingDetail extends BookingSummary {
  id: string;
  event_id: string;
  seats_paise: number;
  fees_paise: number;
  tax_paise: number;
  discount_paise: number;
  promo_code: string | null;
  refund_paise: number;
  address: string | null;
  format: string | null;
  language: string | null;
  tickets: Array<{ code: string; status: string; checked_in_at: string | null; seat_code: string; section: string; row_label: string; seat_number: number; label: string; price_paise: number }>;
}

/** A booking, only if it belongs to `userId` (or any booking when `asAdmin`). */
export async function bookingByRef(ref: string, userId: string, asAdmin = false): Promise<BookingDetail | null> {
  const rows = await sql`
    select b.id, b.ref, b.status, b.payment, b.total_paise::int, b.seats_paise::int, b.fees_paise::int, b.tax_paise::int,
           b.discount_paise::int, b.promo_code, b.created_at, e.id as event_id, e.title, e.starts_at, e.format, e.language,
           e.hero_hue, e.category_slug, v.name as venue_name, v.address, ci.name as city, 0 as seats,
           (select coalesce(sum(r.amount_paise), 0) from payments pm join refunds r on r.payment_id = pm.id where pm.booking_id = b.id)::int as refund_paise
      from bookings b
      join events e on e.id = b.event_id
      join stadiums s on s.id = e.stadium_id
      join venues v on v.id = s.venue_id
      join cities ci on ci.slug = v.city_slug
     where b.ref = ${ref} and (b.user_id = ${userId} or ${asAdmin})`;
  const b = rows[0] as BookingDetail | undefined;
  if (!b) return null;
  b.tickets = (await sql`
    select t.code, t.status, t.checked_in_at, ss.seat_code, sec.code as section, ss.row_label, ss.seat_number,
           p.label, bs.price_paise::int
      from tickets t
      join events e on e.id = t.event_id
      join stadium_seats ss on ss.stadium_id = e.stadium_id and ss.seat_index = t.seat_index
      join stadium_sections sec on sec.stadium_id = ss.stadium_id and sec.section_index = ss.section_index
      join booking_seats bs on bs.booking_id = t.booking_id and bs.seat_index = t.seat_index
      join event_pricing p on p.event_id = t.event_id and p.price_category = bs.price_category
     where t.booking_id = ${b.id}
     order by t.seat_index`) as BookingDetail["tickets"];
  b.seats = b.tickets.length;
  return b;
}

export async function seatLabels(eventId: string, seats: number[]) {
  return (await sql`
    select ss.seat_index, sec.code as section, ss.row_label, ss.seat_number, i.price_category, p.label, p.price_paise::int, p.fee_paise::int
      from events e
      join stadium_seats ss on ss.stadium_id = e.stadium_id and ss.seat_index = any(${seats}::int[])
      join stadium_sections sec on sec.stadium_id = ss.stadium_id and sec.section_index = ss.section_index
      join event_seat_inventory i on i.event_id = e.id and i.seat_index = ss.seat_index
      join event_pricing p on p.event_id = e.id and p.price_category = i.price_category
     where e.id = ${eventId}
     order by ss.seat_index`) as Array<{ seat_index: number; section: string; row_label: string; seat_number: number; price_category: string; label: string; price_paise: number; fee_paise: number }>;
}

/** Public pages for search engines: movies with upcoming shows and upcoming live events. */
export async function sitemapEntries(): Promise<{ movies: { slug: string }[]; events: { slug: string; starts_at: string }[] }> {
  const [movies, events] = await Promise.all([
    sql`select distinct m.slug from movies m join events e on e.movie_id = m.id
         where e.status in ('on_sale', 'sold_out') and e.starts_at > now() and e.source <> 'sample'
         union select m.slug from movies m where m.source = 'tmdb' and m.is_featured`,
    sql`select e.slug, e.starts_at from events e join stadiums s on s.id = e.stadium_id join venues v on v.id = s.venue_id
         where e.movie_id is null and e.status in ('on_sale', 'sold_out') and e.starts_at > now() and not v.is_demo`,
  ]);
  return { movies: movies as { slug: string }[], events: events as { slug: string; starts_at: string }[] };
}

export interface SearchResults { movies: MovieCard[]; events: EventCard[]; venues: { slug: string; name: string; city: string; address: string | null }[] }

/** Site search across films, live events and venues. Words are matched anywhere in the name. */
async function searchDb(q: string): Promise<SearchResults> {
  const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const [movies, events, venues] = await Promise.all([
    sql`select m.id, m.slug, m.title, m.tagline, m.certificate, m.runtime_min, m.genres, m.languages, m.formats,
               m.rating_x10, m.poster_hue, m.release_date::text, m.is_featured, m.poster_url, m.source
          from movies m
         where (m.title ilike ${like} or array_to_string(m.genres, ' ') ilike ${like})
           and exists (select 1 from events e join stadiums s on s.id = e.stadium_id join venues v on v.id = s.venue_id
                        where e.movie_id = m.id and e.status = 'on_sale' and e.starts_at > now() and not v.is_demo)
         order by m.is_featured desc, m.popularity desc nulls last limit 12`,
    sql`select e.id, e.slug, e.title, e.tagline, e.category_slug, c.name as category, e.starts_at, v.name as venue_name,
               ci.name as city, e.hero_hue, e.is_featured, e.status,
               (select min(price_paise) from event_pricing p where p.event_id = e.id)::int as min_price
          from events e
          join event_categories c on c.slug = e.category_slug
          join stadiums s on s.id = e.stadium_id
          join venues v on v.id = s.venue_id
          join cities ci on ci.slug = v.city_slug
         where e.movie_id is null and e.status in ('on_sale', 'sold_out') and e.starts_at > now() and not v.is_demo
           and (e.title ilike ${like} or coalesce(e.tagline, '') ilike ${like} or c.name ilike ${like} or v.name ilike ${like} or ci.name ilike ${like})
         order by e.starts_at limit 24`,
    sql`select v.slug, v.name, ci.name as city, v.address from venues v join cities ci on ci.slug = v.city_slug
         where not v.is_demo and (v.name ilike ${like} or ci.name ilike ${like} or coalesce(v.address, '') ilike ${like})
         order by v.kind = 'stadium' desc, v.name limit 12`,
  ]);
  return { movies: movies as MovieCard[], events: events as EventCard[], venues: venues as SearchResults["venues"] };
}

// Cached public reads (see lib/memo.ts). Short TTLs: listings may lag a write by a few seconds.
export const cities = () => memo("cities", 300_000, citiesDb);
export const moviesNowShowing = (city: string, filters: { language?: string; genre?: string } = {}) =>
  memo(`movies:${city}:${filters.language ?? ""}:${filters.genre ?? ""}`, 20_000, () => moviesNowShowingDb(city, filters));
export const movie = (slug: string) => memo(`movie:${slug}`, 60_000, () => movieDb(slug));
export const showtimes = (movieId: string, city: string) => memo(`showtimes:${movieId}:${city}`, 15_000, () => showtimesDb(movieId, city));
export const liveEvents = (city: string | null, category?: string, opts: { when?: When; maxPrice?: number } = {}) =>
  memo(`events:${city ?? "*"}:${category ?? ""}:${opts.when ?? ""}:${opts.maxPrice ?? ""}`, 20_000, () => liveEventsDb(city, category, opts));
export const seatMap = (eventId: string) => memo(`seatmap:${eventId}`, 300_000, () => seatMapDb(eventId));
export const search = (q: string) => memo(`search:${q.toLowerCase()}`, 30_000, () => searchDb(q));

/**
 * Every seat that isn't free, the same for everyone: what the 3D map polls. Read-only (holds
 * past their time count as free; the next hold attempt tidies them up), and computed at most
 * once a second and a half per event per server, however many people are watching.
 */
export const publicSeatState = (eventId: string): Promise<Omit<SeatState, "mine">> =>
  memo(`seats:${eventId}`, 1_500, async () => {
    const rows = (await sql`
      select seat_index, status from event_seat_inventory
       where event_id = ${eventId} and status <> 'available'
         and (status <> 'held' or held_until > now())`) as Array<{ seat_index: number; status: string }>;
    const out = { held: [] as number[], booked: [] as number[], blocked: [] as number[] };
    for (const r of rows) (r.status === "held" ? out.held : r.status === "booked" ? out.booked : out.blocked).push(r.seat_index);
    return out;
  });

export interface VenueRow {
  id: string;
  slug: string;
  name: string;
  kind: "cinema" | "stadium";
  address: string | null;
  brand: string | null;
  capacity: number | null;
  screens: number | null;
  screens_known: boolean;
  source: string;
  source_url: string | null;
  lat: number | null;
  lon: number | null;
  upcoming: number;
}

/** Real cinemas and stadiums in a city, with how many shows or matches they have coming up. */
async function venuesDb(city: string): Promise<VenueRow[]> {
  return (await sql`
    select v.id, v.slug, v.name, v.kind, v.address, v.brand, v.capacity, v.screens, v.screens_known, v.source, v.source_url, v.lat, v.lon,
           (select count(*) from events e join stadiums s on s.id = e.stadium_id
             where s.venue_id = v.id and e.status = 'on_sale' and e.starts_at > now())::int as upcoming
      from venues v
     where v.city_slug = ${city} and not v.is_demo
     order by v.kind, upcoming desc, v.name`) as VenueRow[];
}

export interface VenueDetail extends VenueRow {
  city: string;
  screens_list: Array<{ id: string; name: string; seat_count: number; engine_venue: string; is_approximate: boolean; layout_note: string | null }>;
  events: Array<{ id: string; slug: string; title: string; starts_at: string; movie_slug: string | null; format: string | null; language: string | null; screen: string; source: string }>;
}

async function venueDb(slug: string): Promise<VenueDetail | null> {
  const v = (await sql`
    select v.id, v.slug, v.name, v.kind, v.address, v.brand, v.capacity, v.screens, v.screens_known, v.source, v.source_url, v.lat, v.lon,
           ci.name as city, 0 as upcoming
      from venues v join cities ci on ci.slug = v.city_slug
     where v.slug = ${slug} and not v.is_demo`)[0] as VenueDetail | undefined;
  if (!v) return null;
  v.screens_list = (await sql`select id, name, seat_count, engine_venue, is_approximate, layout_note from stadiums where venue_id = ${v.id} and retired_at is null order by name`) as VenueDetail["screens_list"];
  v.events = (await sql`
    select e.id, e.slug, e.title, e.starts_at, m.slug as movie_slug, e.format, e.language, s.name as screen, e.source
      from events e join stadiums s on s.id = e.stadium_id left join movies m on m.id = e.movie_id
     where s.venue_id = ${v.id} and e.status = 'on_sale' and e.starts_at > now()
     order by e.starts_at limit 200`) as VenueDetail["events"];
  v.upcoming = v.events.length;
  return v;
}

export const venuesIn = (city: string) => memo(`venues:${city}`, 30_000, () => venuesDb(city));
export const venue = (slug: string) => memo(`venues:one:${slug}`, 30_000, () => venueDb(slug));
