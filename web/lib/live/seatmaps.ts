import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { sql } from "@/lib/db";

/** Where the engine build (npm run build:embed) puts each venue's 3D model and ticket plan. */
const VENUES_DIR = join(process.cwd(), "public", "engine", "data", "venues");

export interface EngineSection { id: string; tier: number; zone: string; side: string; rows: Array<{ n: number; label?: string; seats: Array<[number, ...unknown[]]> }> }
export interface EngineStadium { tiers?: Array<{ id: number; name: string }>; sections: EngineSection[] }
interface EngineTickets { sections: Record<string, { category: string }> }

const ZONE: Record<string, string> = { sideline: "Sideline", end: "End", corner: "Corner" };
const SIDE: Record<string, string> = { N: "North", S: "South", E: "East", W: "West", NE: "North-east", NW: "North-west", SE: "South-east", SW: "South-west" };

/** Seats in an engine venue, read from its model. */
export async function engineSeatCount(engineVenue: string): Promise<number> {
  const data = JSON.parse(await readFile(join(VENUES_DIR, engineVenue, "stadium.json"), "utf8")) as EngineStadium;
  return data.sections.reduce((n, s) => n + s.rows.reduce((m, r) => m + r.seats.length, 0), 0);
}

/**
 * Creates a seat map (stadium, sections, seats) for a venue from an engine model, and returns
 * its id. Seats go in batches, so even a 132,000-seat bowl is a few dozen round trips.
 */
export async function createSeatMap(opts: {
  venueId: string;
  engineVenue: string;
  name: string;
  sport: "cricket" | "football" | "cinema" | "basketball" | "f1";
  capacityPublished?: number | null;
  layoutNote: string;
}): Promise<string> {
  const dir = join(VENUES_DIR, opts.engineVenue);
  const data = JSON.parse(await readFile(join(dir, "stadium.json"), "utf8")) as EngineStadium;
  const tickets = JSON.parse(await readFile(join(dir, "tickets.json"), "utf8")) as EngineTickets;
  const tierName = (id: number) => data.tiers?.find((t) => t.id === id)?.name ?? `Tier ${id}`;
  return insertSeatMap(
    { ...opts, isApproximate: true, layout: null },
    data,
    data.sections.map((s, si) => ({
      name: opts.sport === "cinema"
        ? `${tierName(s.tier)} · ${["Left", "Centre", "Right"][si % 3] ?? `Block ${s.id}`} block`
        : `${tierName(s.tier)} tier · ${ZONE[s.zone] ?? s.zone} ${SIDE[s.side] ?? s.side}`,
      category: tickets.sections[s.id]?.category ?? "C",
    })),
  );
}

/**
 * Writes a seat map from a 3D model: the stadium row, then its sections and seats in the order
 * the viewer numbers them (sections, rows, seats). `sections` names and prices each section.
 */
export async function insertSeatMap(
  opts: { venueId: string; engineVenue: string; name: string; sport: string; capacityPublished?: number | null; layoutNote: string | null; isApproximate: boolean; layout: unknown },
  data: EngineStadium,
  sections: Array<{ name: string; category: string }>,
): Promise<string> {
  const total = data.sections.reduce((n, s) => n + s.rows.reduce((m, r) => m + r.seats.length, 0), 0);
  const [{ id }] = await sql`
    insert into stadiums (venue_id, name, sport, engine_venue, seat_count, is_approximate, capacity_published, layout_note, layout)
    values (${opts.venueId}, ${opts.name}, ${opts.sport}, ${opts.engineVenue}, ${total}, ${opts.isApproximate}, ${opts.capacityPublished ?? null},
            ${opts.layoutNote}, ${opts.layout === null ? null : JSON.stringify(opts.layout)}::jsonb)
    returning id`;
  try {
    const sec = { idx: [] as number[], code: [] as string[], name: [] as string[], tier: [] as number[], cat: [] as string[], count: [] as number[], first: [] as number[] };
    let index = 0;
    for (const [si, s] of data.sections.entries()) {
      const count = s.rows.reduce((m, r) => m + r.seats.length, 0);
      sec.idx.push(si); sec.code.push(s.id); sec.name.push(sections[si].name); sec.tier.push(s.tier);
      sec.cat.push(sections[si].category); sec.count.push(count); sec.first.push(index);
      index += count;
    }
    await sql`
      insert into stadium_sections (stadium_id, section_index, code, name, tier, price_category, seat_count, first_seat)
      select ${id}::uuid, * from unnest(${sec.idx}::int[], ${sec.code}::text[], ${sec.name}::text[], ${sec.tier}::smallint[], ${sec.cat}::text[], ${sec.count}::int[], ${sec.first}::int[])`;

    const seats = { idx: [] as number[], sec: [] as number[], row: [] as number[], inRow: [] as number[], label: [] as string[], num: [] as number[], code: [] as string[] };
    const flush = async () => {
      if (!seats.idx.length) return;
      await sql`
        insert into stadium_seats (stadium_id, seat_index, section_index, row_index, seat_in_row, row_label, seat_number, seat_code)
        select ${id}::uuid, * from unnest(${seats.idx}::int[], ${seats.sec}::int[], ${seats.row}::smallint[], ${seats.inRow}::smallint[], ${seats.label}::text[], ${seats.num}::smallint[], ${seats.code}::text[])`;
      for (const k of Object.keys(seats) as Array<keyof typeof seats>) seats[k].length = 0;
    };
    let n = 0;
    for (const [si, s] of data.sections.entries()) {
      for (const [ri, r] of s.rows.entries()) {
        for (const [ki, seat] of r.seats.entries()) {
          seats.idx.push(n++); seats.sec.push(si); seats.row.push(ri); seats.inRow.push(ki);
          seats.label.push(r.label ?? String(r.n)); seats.num.push(Number(seat[0]));
          seats.code.push(`S-${s.id}-R${String(r.n).padStart(2, "0")}-N${String(seat[0]).padStart(2, "0")}`);
        }
        if (seats.idx.length >= 6000) await flush();
      }
    }
    await flush();
  } catch (err) {
    // Leave no half-built seat map behind.
    await sql`delete from stadiums where id = ${id}`.catch(() => {});
    throw err;
  }
  return id as string;
}
