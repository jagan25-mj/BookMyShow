import { sql } from "@/lib/db";
import { forget } from "@/lib/memo";
import type { User } from "@/lib/session";
import { insertSeatMap, type EngineStadium } from "@/lib/live/seatmaps";
import { buildHall, parseLayout, type HallLayout } from "./layout";
import { standardHall } from "./standard";
import { parseShowUpload, type UploadShow } from "./upload";

/**
 * Theatre partners: a cinema run on Grandstand by its own organizer, which draws its halls and
 * uploads its shows. Only that organizer's members, or an admin, manage it.
 */

export interface PartnerCinema { id: string; name: string; slug: string; city: string; partner_organizer_id: string | null; partner: string | null }
export interface Screen { id: string; name: string; seat_count: number; engine_venue: string; is_approximate: boolean; layout: HallLayout | null; future_shows: number }

/** Cinemas the user runs: their organizers' partner cinemas, or every partner cinema for an admin. */
export async function cinemasFor(user: User): Promise<PartnerCinema[]> {
  return (await sql`
    select v.id, v.name, v.slug, c.name as city, v.partner_organizer_id, o.name as partner
      from venues v join cities c on c.slug = v.city_slug join organizers o on o.id = v.partner_organizer_id
     where v.kind = 'cinema' and not v.is_demo
       and (${user.role === "admin"} or exists (select 1 from organizer_members m where m.organizer_id = v.partner_organizer_id and m.user_id = ${user.id}))
     order by c.name, v.name`) as PartnerCinema[];
}

/** The cinema if the user may manage it (an admin may manage any real cinema, partner or not). */
export async function managedCinema(user: User, venueId: string): Promise<PartnerCinema | null> {
  if (!/^[0-9a-f-]{36}$/.test(venueId)) return null;
  const rows = (await sql`
    select v.id, v.name, v.slug, c.name as city, v.partner_organizer_id, o.name as partner
      from venues v join cities c on c.slug = v.city_slug left join organizers o on o.id = v.partner_organizer_id
     where v.id = ${venueId} and v.kind = 'cinema' and not v.is_demo
       and (${user.role === "admin"} or exists (select 1 from organizer_members m where m.organizer_id = v.partner_organizer_id and m.user_id = ${user.id}))`) as PartnerCinema[];
  return rows[0] ?? null;
}

export async function screensOf(venueId: string): Promise<Screen[]> {
  return (await sql`
    select s.id, s.name, s.seat_count, s.engine_venue, s.is_approximate, s.layout,
           (select count(*) from events e where e.stadium_id = s.id and e.starts_at > now() and e.status = 'on_sale')::int as future_shows
      from stadiums s
     where s.venue_id = ${venueId} and s.sport = 'cinema' and s.retired_at is null
     order by s.name`) as Screen[];
}

/**
 * Makes an organizer a cinema's partner (or none). From then on Grandstand makes no sample shows
 * there, and the sample shows still to come that nobody has booked are taken down.
 */
export async function setPartner(user: User, venueId: string, organizerId: string | null): Promise<{ removed: number }> {
  if (user.role !== "admin") throw new Error("FORBIDDEN");
  const [v] = await sql`update venues set partner_organizer_id = ${organizerId}, updated_at = now() where id = ${venueId} and kind = 'cinema' returning id`;
  if (!v) throw new Error("NOT_FOUND");
  let removed = 0;
  if (organizerId) {
    const gone = await sql`
      delete from events e using stadiums s
       where s.id = e.stadium_id and s.venue_id = ${venueId} and e.source = 'sample' and e.starts_at > now()
         and not exists (select 1 from bookings b where b.event_id = e.id)
         and not exists (select 1 from seat_reservations r where r.event_id = e.id)
      returning e.id`;
    removed = gone.length;
  }
  await sql`insert into audit_log (actor_id, action, entity, entity_id, detail) values (${user.id}, 'partner', 'venue', ${venueId}, ${JSON.stringify({ organizerId })})`;
  forget("movies:", "showtimes:", "venues:", "search:", "events:");
  return { removed };
}

/**
 * A screen with the typical Indian hall for its size (see standard.ts), for a real cinema that
 * hasn't drawn its own. Marked approximate, with a note saying so on the booking page.
 */
export async function createStandardScreen(opts: { venueId: string; name: string; template: string; capacity: number | null; layoutNote: string }): Promise<string> {
  const parsed = parseLayout(standardHall(opts.template, opts.capacity));
  if (!parsed.ok) throw new Error(`standard hall ${opts.template}: ${parsed.error}`);
  const { model, sections } = buildHall(parsed.layout, opts.name);
  return insertSeatMap(
    { venueId: opts.venueId, engineVenue: "custom", name: opts.name, sport: "cinema", capacityPublished: opts.capacity, layoutNote: opts.layoutNote, isApproximate: true, layout: parsed.layout },
    model as unknown as EngineStadium,
    sections,
  );
}

export type LayoutResult = { ok: true; screenId: string; seats: number; moved: number; removed: number } | { ok: false; error: string };

/**
 * Saves a hall layout the cinema typed. The screen is replaced, not changed: a new seat map is
 * built from the layout, shows still to come that nobody has booked move onto it (sample shows
 * are dropped), and the old one is retired with any shows that have bookings.
 * With no screenId, adds a new screen to the cinema.
 */
export async function saveLayout(user: User, opts: { venueId: string; screenId: string | null; name: string; text: string }): Promise<LayoutResult> {
  const cinema = await managedCinema(user, opts.venueId);
  if (!cinema) return { ok: false, error: "You can't change this cinema's halls." };
  const name = opts.name.trim().replace(/\s+/g, " ").slice(0, 40);
  if (name.length < 1) return { ok: false, error: "Give the screen a name, such as Screen 1 or Audi 2." };
  let old: { id: string; name: string } | undefined;
  if (opts.screenId) {
    old = (await sql`select id, name from stadiums where id = ${opts.screenId} and venue_id = ${cinema.id} and sport = 'cinema' and retired_at is null`)[0] as typeof old;
    if (!old) return { ok: false, error: "That screen isn't part of this cinema any more. Reload the page." };
  }
  const clash = await sql`select 1 from stadiums where venue_id = ${cinema.id} and retired_at is null and lower(name) = lower(${name}) and id is distinct from ${old?.id ?? null}`;
  if (clash.length) return { ok: false, error: `This cinema already has a screen called ${name}.` };
  const parsed = parseLayout(opts.text);
  if (!parsed.ok) return parsed;
  const { model, sections } = buildHall(parsed.layout, name);
  const id = await insertSeatMap(
    { venueId: cinema.id, engineVenue: "custom", name, sport: "cinema", capacityPublished: null, layoutNote: null, isApproximate: false, layout: parsed.layout },
    model as unknown as EngineStadium,
    sections,
  );
  let moved = 0;
  let removed = 0;
  if (old) {
    const shows = (await sql`select id, source from untouched_future_shows(${old.id}::uuid)`) as Array<{ id: string; source: string }>;
    const keep = shows.filter((s) => s.source !== "sample").map((s) => s.id);
    const drop = shows.filter((s) => s.source === "sample").map((s) => s.id);
    if (keep.length) {
      // Seats are numbered afresh on the new map: forget any opened inventory, it is rebuilt on first use.
      await sql`delete from event_seat_inventory where event_id = any(${keep}::uuid[])`;
      moved = (await sql`update events set stadium_id = ${id}, updated_at = now() where id = any(${keep}::uuid[]) returning id`).length;
    }
    if (drop.length) removed = (await sql`delete from events where id = any(${drop}::uuid[]) returning id`).length;
    await sql`update stadiums set retired_at = now() where id = ${old.id}`;
  }
  await sql`insert into audit_log (actor_id, action, entity, entity_id, detail)
            values (${user.id}, 'layout', 'stadium', ${id}, ${JSON.stringify({ venue: cinema.id, replaces: old?.id ?? null, seats: parsed.seats })})`;
  forget("seatmap:", "event:", "movies:", "showtimes:", "venues:", "search:");
  return { ok: true, screenId: id, seats: parsed.seats, moved, removed };
}

export type UploadResult = { ok: true; added: number; replaced: number; skipped: number } | { ok: false; errors: string[] };

/**
 * Puts a cinema's pasted week of shows on sale. For each screen and day in the upload, the shows
 * already there that nobody has booked are replaced, so uploading a corrected week is safe.
 */
export async function uploadShows(user: User, venueId: string, text: string): Promise<UploadResult> {
  const cinema = await managedCinema(user, venueId);
  if (!cinema) return { ok: false, errors: ["You can't add shows for this cinema."] };
  if (!cinema.partner_organizer_id) return { ok: false, errors: ["Link the cinema to its organizer (Admin, Cinema partners) before uploading its shows."] };
  const screens = (await sql`select id, name from stadiums where venue_id = ${cinema.id} and sport = 'cinema' and retired_at is null`) as Array<{ id: string; name: string }>;
  const films = (await sql`
    select id, title from movies where source in ('tmdb', 'wikipedia') and (release_date is null or release_date > current_date - 180)`) as Array<{ id: string; title: string }>;
  const parsed = parseShowUpload(text, { screens, films });
  if (!parsed.ok) return parsed;
  const now = Date.now();
  const at = (s: UploadShow) => new Date(`${s.date}T${s.time}:00+05:30`);
  const upcoming = parsed.shows.filter((s) => at(s).getTime() >= now + 15 * 60_000);
  const skipped = parsed.shows.length - upcoming.length;
  if (!upcoming.length) return { ok: false, errors: ["Every show in the upload has already started or starts within 15 minutes."] };
  const movies = new Map(
    ((await sql`select id, slug, title, runtime_min, certificate, poster_hue from movies where id = any(${[...new Set(upcoming.map((s) => s.movieId))]}::uuid[])`) as Array<{ id: string; slug: string; title: string; runtime_min: number | null; certificate: string; poster_hue: number }>).map((m) => [m.id, m]),
  );

  // Replace what's there, screen by screen and day by day.
  let replaced = 0;
  const pairs = [...new Set(upcoming.map((s) => `${s.screenId} ${s.date}`))];
  for (const p of pairs) {
    const [screenId, date] = p.split(" ");
    const from = new Date(`${date}T00:00:00+05:30`).toISOString();
    const to = new Date(new Date(`${date}T00:00:00+05:30`).getTime() + 86_400_000).toISOString();
    replaced += (await sql`
      delete from events e
       where e.stadium_id = ${screenId} and e.starts_at >= ${from} and e.starts_at < ${to} and e.starts_at > now()
         and e.source in ('sample', 'organizer')
         and not exists (select 1 from bookings b where b.event_id = e.id)
         and not exists (select 1 from seat_reservations r where r.event_id = e.id)
      returning e.id`).length;
  }

  const ev = { title: [] as string[], slug: [] as string[], stadium: [] as string[], starts: [] as string[], dur: [] as number[], lang: [] as string[], age: [] as (number | null)[], hue: [] as number[], movie: [] as string[], format: [] as string[] };
  const priced: Array<UploadShow["prices"]> = [];
  const venueSlug = cinema.slug;
  for (const s of upcoming) {
    const m = movies.get(s.movieId)!;
    ev.title.push(m.title);
    ev.slug.push(`${m.slug}-${venueSlug}-${s.date.slice(5)}-${s.time.replace(":", "")}-${Math.random().toString(36).slice(2, 6)}`.replace(/[^a-z0-9-]/g, "").slice(0, 120));
    ev.stadium.push(s.screenId); ev.starts.push(at(s).toISOString()); ev.dur.push((m.runtime_min ?? 150) + 15);
    ev.lang.push(s.language); ev.age.push(m.certificate === "A" ? 18 : null); ev.hue.push(m.poster_hue); ev.movie.push(m.id); ev.format.push(s.format);
    priced.push(s.prices);
  }
  const org = cinema.partner_organizer_id;
  const made = (await sql`
    insert into events (organizer_id, category_slug, stadium_id, title, slug, starts_at, duration_min, language, age_limit, status, hero_hue, movie_id, format, source)
    select ${org}::uuid, 'movies', st, ti, sl, sa, du, la, ag, 'on_sale', hu, mo, fo, 'organizer'
      from unnest(${ev.stadium}::uuid[], ${ev.title}::text[], ${ev.slug}::text[], ${ev.starts}::timestamptz[], ${ev.dur}::int[],
                  ${ev.lang}::text[], ${ev.age}::smallint[], ${ev.hue}::smallint[], ${ev.movie}::uuid[], ${ev.format}::text[])
             as t(st, ti, sl, sa, du, la, ag, hu, mo, fo)
    returning id, slug`) as Array<{ id: string; slug: string }>;
  const priceOf = new Map(ev.slug.map((sl, i) => [sl, priced[i]]));
  const LABELS = ["Prime", "Executive", "Classic", "Value"];
  const pe: string[] = [], pc: string[] = [], pl: string[] = [], pp: number[] = [], pf: number[] = [];
  made.forEach((e) => {
    const p = priceOf.get(e.slug)!;
    ["A", "B", "C", "D"].forEach((c, k) => {
      pe.push(e.id); pc.push(c); pl.push(LABELS[k]); pp.push(Math.round(p[k] * 100)); pf.push(3000);
    });
  });
  await sql`insert into event_pricing (event_id, price_category, label, price_paise, fee_paise)
            select * from unnest(${pe}::uuid[], ${pc}::text[], ${pl}::text[], ${pp}::bigint[], ${pf}::bigint[])`;
  await sql`insert into audit_log (actor_id, action, entity, entity_id, detail)
            values (${user.id}, 'upload_shows', 'venue', ${cinema.id}, ${JSON.stringify({ added: made.length, replaced })})`;
  forget("movies:", "showtimes:", "venues:", "search:", "events:");
  return { ok: true, added: made.length, replaced, skipped };
}
