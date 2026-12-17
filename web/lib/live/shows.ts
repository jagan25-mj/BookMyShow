import { sql } from "@/lib/db";
import { CITIES } from "@/lib/catalog/cities";
import { screenPlan } from "./parse";
import { createStandardScreen } from "@/lib/halls/screens";
import { HALL_LABELS } from "@/lib/halls/standard";
import { fresh, runOnce } from "./sync-state";

/**
 * Showtimes. Cinemas don't publish their schedules openly, so until a cinema runs its own shows
 * on Grandstand (a partner cinema, venues.partner_organizer_id), each real screen gets a sample
 * schedule of real films now in release: these shows are marked `source = 'sample'` and the site
 * labels them as sample showtimes. Partner cinemas get none.
 */
const DAYS = 3;
const MULTIPLEX_SLOTS = ["10:00", "13:15", "16:30", "19:45", "22:45"];
const SINGLE_SLOTS = ["11:00", "14:30", "18:00", "21:30"];

const LAYOUT_NOTE = "This cinema hasn't published its seat plan, so the hall is laid out the way Indian screens of its size usually are.";

async function ensureScreens(v: { id: string; name: string; brand: string | null; screens: number; capacity: number | null }) {
  const have = (await sql`select id, name, engine_venue from stadiums where venue_id = ${v.id} and retired_at is null order by name`) as Array<{ id: string; name: string; engine_venue: string }>;
  const plan = screenPlan(v);
  const out: Array<{ id: string; template: string; index: number }> = [];
  for (const [i, p] of plan.entries()) {
    let s = have.find((h) => h.name === p.name);
    if (!s) {
      const id = await createStandardScreen({ venueId: v.id, name: p.name, template: p.template, capacity: v.screens <= 1 ? v.capacity : null, layoutNote: LAYOUT_NOTE });
      s = { id, name: p.name, engine_venue: "custom" };
    }
    out.push({ id: s.id, template: p.template, index: i });
  }
  return out;
}

interface Film { id: string; slug: string; title: string; languages: string[]; runtime_min: number | null; certificate: string; poster_hue: number }

/** Films for a city, best first: those in the city's own languages, then Hindi and English, by popularity. */
async function filmsFor(slug: string, day: string): Promise<Film[]> {
  const city = CITIES.find((c) => c.slug === slug);
  const local = city?.languages ?? [];
  const rows = (await sql`
    select id, slug, title, languages, runtime_min, certificate, poster_hue, popularity, release_date::text
      from movies
     where source in ('tmdb', 'wikipedia') and release_date <= ${day}::date and release_date > ${day}::date - 60
     order by popularity desc nulls last, release_date desc`) as Array<Film & { popularity: number | null }>;
  const score = (f: Film) => (f.languages.some((l) => local.includes(l)) ? 3 : 0) + (f.languages.includes("Hindi") ? 1 : 0) + (f.languages.includes("English") ? 1 : 0);
  const usable = rows.filter((f) => score(f) > 0);
  return usable.sort((a, b) => score(b) - score(a) || 0).slice(0, 12);
}

/** IST date (YYYY-MM-DD) `d` days from today. */
const istDay = (d: number) => new Date(Date.now() + 5.5 * 3600_000 + d * 86_400_000).toISOString().slice(0, 10);

// Rupees by price category A..D (recliner, prime, executive, classic in a multiplex; balcony to
// front stalls in a single screen), as Indian halls price them: the back rows dearest.
const PRICES = {
  metro: { multiplex: [600, 350, 280, 200], lounge: [650, 650, 650, 650], single: [250, 180, 150, 100] },
  town: { multiplex: [450, 260, 200, 150], lounge: [500, 500, 500, 500], single: [180, 140, 110, 80] },
};
const LABELS = HALL_LABELS;

/** Creates the next few days of sample shows for every real cinema in a city (twice a day at most). */
export async function syncShows(slug: string, force = false): Promise<void> {
  const key = `shows:${slug}`;
  if (!force && (await fresh(key, 12 * 3600_000, 20 * 60_000))) return;
  await runOnce(key, async () => {
    await sql`select prune_past_sample_shows()`;
    const city = CITIES.find((c) => c.slug === slug);
    const tier = city?.popular ? "metro" : "town";
    const org = (await sql`
      insert into organizers (name, slug, contact_email) values ('Grandstand Cinemas Partner Desk', 'grandstand-cinemas-desk', 'cinemas@grandstand.example')
      on conflict (slug) do update set name = excluded.name returning id`)[0].id as string;
    const venues = (await sql`
      select id, name, slug, brand, screens, capacity from venues
       where city_slug = ${slug} and kind = 'cinema' and source = 'osm' and not is_demo and partner_organizer_id is null
       order by name`) as Array<{ id: string; name: string; slug: string; brand: string | null; screens: number; capacity: number | null }>;
    // Nothing to schedule yet: record a failure so it is tried again soon, not in 12 hours.
    if (!venues.length) throw new Error("no cinemas loaded for this city yet");
    let made = 0;
    let filmsSeen = 0;
    for (let d = 0; d < DAYS; d++) {
      const day = istDay(d);
      const films = await filmsFor(slug, day);
      filmsSeen += films.length;
      if (!films.length) continue;
      for (const [vi, v] of venues.entries()) {
        const screens = await ensureScreens(v);
        const ev = { ext: [] as string[], slug: [] as string[], stadium: [] as string[], movie: [] as string[], title: [] as string[], starts: [] as string[], dur: [] as number[], lang: [] as string[], age: [] as (number | null)[], hue: [] as number[], kind: [] as string[] };
        for (const s of screens) {
          const single = v.screens <= 1;
          const kind = s.template === "hall-lounge" ? "lounge" : single ? "single" : "multiplex";
          // Each screen plays one film a day; the big screen gets the top film.
          const film = films[(s.index + vi + d) % Math.min(films.length, Math.max(1, screens.length + 1))];
          const slots = single ? SINGLE_SLOTS : MULTIPLEX_SLOTS;
          const shift = single ? 0 : (s.index % 3) * 20;
          for (const [ti, time] of slots.entries()) {
            const [h, m] = time.split(":").map(Number);
            const startsAt = new Date(`${day}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00+05:30`);
            startsAt.setMinutes(startsAt.getMinutes() + shift);
            if (startsAt.getTime() < Date.now() + 30 * 60_000) continue;
            const language = film.languages.find((l) => city?.languages.includes(l)) ?? film.languages[0] ?? "English";
            ev.ext.push(`show:${v.id}:${s.index}:${day}:${ti}`);
            ev.slug.push(`${film.slug}-${v.slug}-${s.index + 1}-${day.slice(5)}-${time.replace(":", "")}`.slice(0, 120));
            ev.stadium.push(s.id); ev.movie.push(film.id); ev.title.push(film.title); ev.starts.push(startsAt.toISOString());
            ev.dur.push((film.runtime_min ?? 150) + 15); ev.lang.push(language); ev.age.push(film.certificate === "A" ? 18 : null);
            ev.hue.push(film.poster_hue); ev.kind.push(kind);
          }
        }
        if (!ev.ext.length) continue;
        const inserted = (await sql`
          insert into events (organizer_id, category_slug, stadium_id, title, slug, starts_at, duration_min, language, age_limit, status,
                              hero_hue, movie_id, format, source, external_id)
          select ${org}::uuid, 'movies', st, ti, sl, sa, du, la, ag, 'on_sale', hu, mo, '2D', 'sample', ex
            from unnest(${ev.stadium}::uuid[], ${ev.title}::text[], ${ev.slug}::text[], ${ev.starts}::timestamptz[], ${ev.dur}::int[],
                        ${ev.lang}::text[], ${ev.age}::smallint[], ${ev.hue}::smallint[], ${ev.movie}::uuid[], ${ev.ext}::text[])
                 as t(st, ti, sl, sa, du, la, ag, hu, mo, ex)
          on conflict do nothing
          returning id, external_id`) as Array<{ id: string; external_id: string }>;
        if (!inserted.length) continue;
        const kindOf = new Map(ev.ext.map((x, i) => [x, ev.kind[i] as keyof typeof LABELS]));
        const pe: string[] = [], pc: string[] = [], pl: string[] = [], pp: number[] = [], pf: number[] = [];
        for (const e of inserted) {
          const k = kindOf.get(e.external_id) ?? "multiplex";
          ["A", "B", "C", "D"].forEach((c, i) => {
            pe.push(e.id); pc.push(c); pl.push(LABELS[k][i]); pp.push(PRICES[tier][k][i] * 100); pf.push((k === "single" ? 15 : 30) * 100);
          });
        }
        await sql`insert into event_pricing (event_id, price_category, label, price_paise, fee_paise)
                  select * from unnest(${pe}::uuid[], ${pc}::text[], ${pl}::text[], ${pp}::bigint[], ${pf}::bigint[])`;
        made += inserted.length;
      }
    }
    if (!filmsSeen) throw new Error("no films in release to schedule yet");
    return `${venues.length} cinemas, ${made} new sample shows`;
  });
}
