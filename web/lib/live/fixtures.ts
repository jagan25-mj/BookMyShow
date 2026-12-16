import { sql } from "@/lib/db";
import { STADIUMS } from "@/lib/catalog/stadiums";
import { stadiumSeatMap } from "./catalog";
import { fetchJson } from "./http";
import { kickoff, matchStadium, type TsdbEvent } from "./parse";
import { fresh, runOnce } from "./sync-state";

/**
 * Upcoming matches in India from TheSportsDB. The free key ("123") gives each league's fixtures
 * one day at a time, which is enough for the next two weeks; set THESPORTSDB_KEY for a paid key.
 * A fixture is listed only when its ground is one of the catalog's real stadiums.
 */
const LEAGUES = [
  { id: 4791, name: "Indian Super League", category: "football" },
  { id: 4797, name: "Indian Football League", category: "football" },
  { id: 4460, name: "Indian Premier League", category: "cricket" },
] as const;
const DAYS = 14;

const PRICES = {
  football: [["A", "VIP", 1500, 40], ["B", "Premium", 800, 30], ["C", "Standard", 400, 20], ["D", "Value", 250, 15]],
  cricket: [["A", "VIP", 6000, 60], ["B", "Premium", 3000, 40], ["C", "Standard", 1500, 30], ["D", "Value", 800, 20]],
} as const;

const istDay = (d: number) => new Date(Date.now() + 5.5 * 3600_000 + d * 86_400_000).toISOString().slice(0, 10);

/** Reads the next two weeks of fixtures every 6 hours and lists those at catalog stadiums. */
export async function syncFixtures(force = false): Promise<void> {
  if (!force && (await fresh("fixtures", 6 * 3600_000, 30 * 60_000))) return;
  await runOnce("fixtures", async () => {
    const key = (process.env.THESPORTSDB_KEY ?? "").trim() || "123";
    const found: Array<TsdbEvent & { category: "football" | "cricket" }> = [];
    // The free key is rate-limited (it answered 429 at one request every 2 s from Render), so go
    // slowly, wait a minute when told to, and keep what was read if it still refuses.
    const gap = key === "123" ? 7_000 : 600;
    const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));
    let refused = 0;
    read: for (const league of LEAGUES) {
      for (let d = 0; d < DAYS; d++) {
        const url = `https://www.thesportsdb.com/api/v1/json/${encodeURIComponent(key)}/eventsday.php?d=${istDay(d)}&l=${league.id}`;
        for (let attempt = 0; ; attempt++) {
          try {
            const r = await fetchJson<{ events: TsdbEvent[] | null }>(url, { timeoutMs: 15_000 });
            for (const e of r.events ?? []) found.push({ ...e, category: league.category });
            break;
          } catch (err) {
            if (!String(err).includes("429") || attempt >= 1) {
              if (++refused >= 3) break read;
              break;
            }
            await sleep(65_000);
          }
        }
        await sleep(gap);
      }
    }
    if (!found.length && refused) throw new Error("TheSportsDB refused every request (rate limit); trying again later");
    const org = (await sql`
      insert into organizers (name, slug, contact_email) values ('Grandstand Live', 'grandstand-live', 'events@grandstand.example')
      on conflict (slug) do update set name = excluded.name returning id`)[0].id as string;
    let listed = 0;
    const skipped = new Set<string>();
    for (const e of found) {
      const at = kickoff(e);
      if (!at || at.getTime() < Date.now() + 2 * 3600_000 || e.strPostponed === "yes" || (e.strCountry && e.strCountry !== "India")) continue;
      const stadium = matchStadium(e, STADIUMS);
      if (!stadium) {
        skipped.add(e.strVenue || `${e.strHomeTeam} home ground`);
        continue;
      }
      const venue = (await sql`select id from venues where external_id = ${`catalog:${stadium.slug}`}`)[0];
      if (!venue) continue;
      const exists = (await sql`select id from events where external_id = ${`tsdb:${e.idEvent}`}`)[0];
      if (exists) {
        await sql`update events set starts_at = ${at.toISOString()}, updated_at = now() where id = ${exists.id} and source = 'fixture'`;
        continue;
      }
      const stadiumId = await stadiumSeatMap(venue.id);
      const title = e.strHomeTeam && e.strAwayTeam ? `${e.strHomeTeam} vs ${e.strAwayTeam}` : e.strEvent;
      const slug = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 90)}-${e.idEvent}`;
      const [row] = await sql`
        insert into events (organizer_id, category_slug, stadium_id, title, slug, tagline, description, starts_at, duration_min, status,
                            is_featured, hero_hue, source, external_id, competition, home_team, away_team)
        values (${org}, ${e.category}, ${stadiumId}, ${title}, ${slug}, ${e.strLeague}, ${`${e.strLeague} fixture at ${stadium.name}. Kick-off time from TheSportsDB; check with the organiser before you travel.`},
                ${at.toISOString()}, ${e.category === "cricket" ? 240 : 120}, 'on_sale', true, ${e.category === "cricket" ? 25 : 210},
                'fixture', ${`tsdb:${e.idEvent}`}, ${e.strLeague}, ${e.strHomeTeam}, ${e.strAwayTeam})
        on conflict do nothing returning id`;
      if (!row) continue;
      for (const [cat, label, rupees, fee] of PRICES[e.category]) {
        await sql`insert into event_pricing (event_id, price_category, label, price_paise, fee_paise) values (${row.id}, ${cat}, ${label}, ${rupees * 100}, ${fee * 100})`;
      }
      listed++;
    }
    return `${found.length} fixtures read${refused ? ` (${refused} days skipped: rate limit)` : ""}, ${listed} new listed${skipped.size ? `; grounds not in the catalog: ${[...skipped].slice(0, 8).join(", ")}` : ""}`;
  });
}
