/**
 * A cinema's own hall layout, typed by the theatre, turned into the 3D model the seat viewer
 * draws (the same stadium.json shape the engine builds for its templates) and the seat rows
 * Grandstand sells. Pure functions with no imports, so unit tests run them with node --test.
 *
 * The layout is plain text, one line per row, front row (nearest the screen) first:
 *
 *   Stalls
 *   A: 7 | 12 | 7 : C
 *   B: 7 | 12 | 7 : C
 *   ...
 *   Balcony
 *   A: 2 . 8 | 10 : A
 *
 * A line without a colon starts a level (Stalls, Balcony; add "(wide seats)" for recliners).
 * In a row, a number is that many seats side by side, "|" is an aisle, "." is one empty seat
 * space and "-" is a block left empty in that row. The last ": X" is the row's price category,
 * A (dearest) to D; without it the row is C. Add "recliner" after it (": A recliner") for a row
 * of wide recliners with more legroom, as at the back of most multiplex screens. Seats are
 * numbered 1, 2, 3... from the left as you face the screen.
 */

export type Category = "A" | "B" | "C" | "D";

export interface LayoutRow {
  label: string;
  /** Blocks between aisles, left to right; null where the row leaves that block empty. Each block is runs of seats (> 0) and gaps (< 0, in seat spaces). */
  blocks: Array<number[] | null>;
  category: Category;
  /** Wide recliners with more legroom. */
  recliner?: boolean;
}

export interface LayoutLevel {
  name: string;
  wide: boolean;
  rows: LayoutRow[];
}

export interface HallLayout {
  version: 1;
  levels: LayoutLevel[];
  /** The text it was read from, kept so the theatre can edit it again. */
  source: string;
}

export const LIMITS = { levels: 2, rowsPerLevel: 40, seatsPerRow: 80, blocksPerRow: 6, seats: 3000 } as const;

export type ParseResult = { ok: true; layout: HallLayout; seats: number } | { ok: false; error: string };

const CATEGORIES = new Set(["A", "B", "C", "D"]);

/** Reads a hall layout typed by a theatre. Errors name the line, so they can be fixed. */
export function parseLayout(text: string): ParseResult {
  const levels: LayoutLevel[] = [];
  let seats = 0;
  const lines = text.replace(/\r/g, "").split("\n");
  for (const [i, raw] of lines.entries()) {
    const line = raw.replace(/#.*$/, "").trim();
    const at = `Line ${i + 1}`;
    if (!line) continue;
    if (!line.includes(":")) {
      if (levels.length >= LIMITS.levels) return { ok: false, error: `${at}: a hall can have at most ${LIMITS.levels} levels (such as Stalls and Balcony).` };
      const wide = /\(\s*wide(\s+seats)?\s*\)/i.test(line);
      const name = line.replace(/\(.*?\)/g, "").trim().slice(0, 30);
      if (!name) return { ok: false, error: `${at}: give the level a name, such as Stalls.` };
      levels.push({ name, wide, rows: [] });
      continue;
    }
    if (!levels.length) levels.push({ name: "Stalls", wide: false, rows: [] });
    const level = levels[levels.length - 1];
    const parts = line.split(":").map((p) => p.trim());
    if (parts.length > 3) return { ok: false, error: `${at}: write a row as "A: 7 | 12 | 7 : C".` };
    const label = parts[0].toUpperCase();
    if (!/^[A-Z0-9]{1,3}$/.test(label)) return { ok: false, error: `${at}: a row name is 1 to 3 letters or digits, such as A or AA.` };
    if (level.rows.some((r) => r.label === label)) return { ok: false, error: `${at}: ${level.name} already has a row ${label}.` };
    let category: Category = "C";
    let recliner = false;
    if (parts.length === 3) {
      const words = parts[2].toUpperCase().split(/\s+/).filter(Boolean);
      recliner = words.some((w) => /^RECLINERS?$|^WIDE$/.test(w));
      const c = words.filter((w) => !/^RECLINERS?$|^WIDE$/.test(w));
      if (c.length > 1 || (c.length === 1 && !CATEGORIES.has(c[0]))) return { ok: false, error: `${at}: end the row with its price category, A, B, C or D, and "recliner" for recliners.` };
      if (c.length) category = c[0] as Category;
    }
    const blocks: Array<number[] | null> = [];
    for (const chunk of parts[1].split("|")) {
      const tokens = chunk.trim().split(/\s+/).filter(Boolean);
      if (tokens.length === 1 && tokens[0] === "-") {
        blocks.push(null);
        continue;
      }
      const runs: number[] = [];
      for (const t of tokens) {
        if (/^\.+$/.test(t)) runs.push(-t.length);
        else if (/^\d{1,3}$/.test(t) && Number(t) > 0) runs.push(Number(t));
        else return { ok: false, error: `${at}: "${t}" isn't a number of seats, "." (an empty space) or "-" (an empty block).` };
      }
      if (!runs.some((r) => r > 0)) return { ok: false, error: `${at}: each block between aisles needs seats, or "-" if it is empty in this row.` };
      // Gaps at either end of a block are just a narrower block.
      while (runs[0] < 0) runs.shift();
      while (runs[runs.length - 1] < 0) runs.pop();
      blocks.push(runs);
    }
    if (blocks.length > LIMITS.blocksPerRow) return { ok: false, error: `${at}: at most ${LIMITS.blocksPerRow} blocks between aisles in a row.` };
    if (!blocks.some(Boolean)) return { ok: false, error: `${at}: row ${label} has no seats.` };
    const n = blocks.reduce((m, b) => m + (b ?? []).reduce((k, r) => k + Math.max(0, r), 0), 0);
    if (n > LIMITS.seatsPerRow) return { ok: false, error: `${at}: row ${label} has ${n} seats; the most a row can have is ${LIMITS.seatsPerRow}.` };
    if (level.rows.length >= LIMITS.rowsPerLevel) return { ok: false, error: `${at}: ${level.name} has more than ${LIMITS.rowsPerLevel} rows.` };
    level.rows.push(recliner ? { label, blocks, category, recliner } : { label, blocks, category });
    seats += n;
  }
  const empty = levels.find((l) => !l.rows.length);
  if (empty) return { ok: false, error: `${empty.name} has no rows. Add rows under it, such as "A: 7 | 12 | 7".` };
  if (!levels.length) return { ok: false, error: `Type the hall's rows, one per line, such as "A: 7 | 12 | 7".` };
  if (seats > LIMITS.seats) return { ok: false, error: `That's ${seats} seats; a screen can have at most ${LIMITS.seats}.` };
  return { ok: true, layout: { version: 1, levels, source: text.trim() }, seats };
}

/* ---------- the 3D model ---------- */

type SeatTuple = [n: number, x: number, y: number, z: number, yaw: number];
interface Row { n: number; label?: string; seats: SeatTuple[] }
export interface Section { id: string; tier: number; zone: "end"; side: "S"; rowDepth: number; rowOffset?: number; rows: Row[] }
interface TierLayout { id: number; name: string; frontD: number; frontY: number; backD: number; topY: number; rise: number; rowDepth: number; parapet: number; rowY: number[] }

export interface HallModel {
  version: 2;
  name: string;
  sport: "cinema";
  tiers: Array<{ id: number; name: string }>;
  pitch: { length: number; width: number };
  seat: { spacing: number; inset: number; aisle: number; eyeHeight: number };
  shell: {
    shape: { sx: number; sz: number; r0: number };
    stands: Array<{ side: "S"; tiers: TierLayout[]; outerD: number; roof: { outerD: number; innerD: number; outerY: number; innerY: number; thickness: number } } | null>;
    apron: number;
  };
  sections: Section[];
  crowd: { home: string[] };
}

/** What Grandstand keeps for each section: its name for tickets, level and price category. */
export interface SectionInfo { name: string; tier: number; category: Category }

const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d + 0;
const AISLE = 1.1;
const INSET = 0.5;
const R0 = 2;

/** Width a block takes across the hall, seat centre to seat centre. */
const blockUnits = (b: number[]) => b.reduce((m, r) => m + Math.abs(r), 0);

const BLOCK_NAMES: Record<number, string[]> = { 2: ["Left", "Right"], 3: ["Left", "Centre", "Right"], 4: ["Far left", "Left", "Right", "Far right"] };

/**
 * Builds the 3D hall for a layout: rows run straight across, rising away from the screen;
 * blocks line up on their aisles (the left block against the aisle on its right, the right block
 * against the one on its left), so steps run straight up the hall.
 */
export function buildHall(layout: HallLayout, name: string): { model: HallModel; sections: SectionInfo[] } {
  // Across the hall: where every row's seats go, level by level.
  type Placed = { level: number; row: number; block: number; key: string; seats: Array<{ x: number; n: number }> };
  const placed: Placed[] = [];
  let halfWidth = 0;
  let spacingMax = 0.55;
  const spacingOf = (level: LayoutLevel, row: LayoutRow) => (level.wide || row.recliner ? 0.95 : 0.55);
  layout.levels.forEach((level, li) => {
    const K = Math.max(...level.rows.map((r) => r.blocks.length));
    const gap = AISLE + 0.55;
    // Column widths for rows that have every block.
    const width = Array.from({ length: K }, (_, k) => Math.max(0, ...level.rows.filter((r) => r.blocks.length === K && r.blocks[k]).map((r) => (blockUnits(r.blocks[k]!) - 1) * spacingOf(level, r))));
    const total = width.reduce((m, w) => m + w, 0) + (K - 1) * gap;
    level.rows.forEach((row, ri) => {
      const s = spacingOf(level, row);
      spacingMax = Math.max(spacingMax, s);
      const m = row.blocks.length;
      let left: number[];
      let span: number[];
      if (m === K) {
        span = width;
        left = [];
        let x = -total / 2;
        for (const w of width) { left.push(x); x += w + gap; }
      } else {
        // A row with fewer blocks (such as a full back row) is centred on its own.
        span = row.blocks.map((b) => (b ? (blockUnits(b) - 1) * s : 0));
        const t = span.reduce((a, w) => a + w, 0) + (m - 1) * gap;
        left = [];
        let x = -t / 2;
        for (const w of span) { left.push(x); x += w + gap; }
      }
      let n = 0;
      row.blocks.forEach((b, k) => {
        const seats: Array<{ x: number; n: number }> = [];
        if (b) {
          const w = (blockUnits(b) - 1) * s;
          const slack = span[k] - w;
          const shift = m === 1 ? slack / 2 : k === 0 ? slack : k === m - 1 ? 0 : slack / 2;
          let x = left[k] + shift;
          for (const r of b) {
            if (r < 0) { x += -r * s; continue; }
            for (let i = 0; i < r; i++) { seats.push({ x: round(x), n: ++n }); x += s; }
          }
          halfWidth = Math.max(halfWidth, Math.abs(seats[0].x), Math.abs(seats[seats.length - 1].x));
        }
        // Rows belong together in a section while they have the same blocks and price.
        const mask = row.blocks.map((x) => (x ? "1" : "0")).join("");
        placed.push({ level: li, row: ri, block: k, key: `${m}/${mask}/${row.category}/${row.recliner ? "r" : ""}`, seats });
      });
    });
  });

  // The room: as wide as the widest row with a metre or more each side, and the screen in front.
  const length = Math.max(14, 2 * Math.ceil(halfWidth + 2));
  const width = Math.max(10, Math.round(length * 0.68));
  const shape = { sx: length / 2 - 1, sz: width / 2 - 0.5, r0: R0 };
  const zFront = shape.sz + R0;

  // Front to back: each level's rows rise away from the screen; a balcony sits above and behind.
  const tiers: TierLayout[] = [];
  const rowDs: number[][] = [];
  layout.levels.forEach((level, li) => {
    const rows = level.rows.length;
    const prev = tiers[li - 1];
    const rowDepth = level.wide ? 1.5 : li === 0 ? 1.05 : 1.0;
    // Recliner rows need more legroom; every other row keeps the level's depth.
    const depthOf = (r: number) => (level.wide || level.rows[r].recliner ? 1.5 : rowDepth);
    // Long stalls rise more gently, so a big single screen stays a believable height.
    const rise = li === 0 ? (rows <= 16 ? 0.7352 : Math.max(0.3, 11.03 / (rows - 1))) : 0.7002;
    const frontD = prev ? prev.backD + 0.8 : 0;
    const frontY = prev ? prev.topY + 3.2 : 0.3;
    const rowY = Array.from({ length: rows }, (_, i) => round(frontY + i * rise));
    const rowD: number[] = [];
    let d = frontD;
    for (let r = 0; r < rows; r++) { rowD.push(d); d += depthOf(r); }
    tiers.push({ id: li + 1, name: level.name, frontD: round(frontD, 3), frontY: round(frontY, 3), backD: round(d, 3), topY: round(frontY + (rows - 1) * rise, 3), rise: round(rise, 4), rowDepth, parapet: li === 0 ? 0.5 : 1, rowY });
    rowDs.push(rowD);
  });
  const last = tiers[tiers.length - 1];
  const outerD = round(last.backD + 4, 3);

  // Sections: per level, a run of rows with the same blocks and price, one section per block.
  const sections: Section[] = [];
  const info: SectionInfo[] = [];
  layout.levels.forEach((level, li) => {
    const t = tiers[li];
    let start = 0;
    while (start < level.rows.length) {
      const key = placed.find((p) => p.level === li && p.row === start)!.key;
      let end = start + 1;
      while (end < level.rows.length && placed.find((p) => p.level === li && p.row === end)!.key === key) end++;
      const blocks = level.rows[start].blocks.length;
      for (let k = 0; k < blocks; k++) {
        if (!level.rows[start].blocks[k]) continue;
        const rows: Row[] = [];
        for (let r = start; r < end; r++) {
          const p = placed.find((q) => q.level === li && q.row === r && q.block === k)!;
          const z = round(zFront + rowDs[li][r] + INSET);
          rows.push({ n: r - start + 1, label: level.rows[r].label, seats: p.seats.map((s) => [s.n, s.x, t.rowY[r], z, -3.1416] as SeatTuple) });
        }
        const depth = level.wide || level.rows[start].recliner ? 1.5 : t.rowDepth;
        sections.push({ id: String(sections.length + 1), tier: li + 1, zone: "end", side: "S", rowDepth: depth, ...(start ? { rowOffset: start } : {}), rows });
        const names = BLOCK_NAMES[blocks];
        const block = blocks === 1 ? "" : ` · ${names?.[k] ?? `Block ${k + 1}`}`;
        const span = end - start === 1 ? `Row ${level.rows[start].label}` : `Rows ${level.rows[start].label}–${level.rows[end - 1].label}`;
        const kind = level.rows[start].recliner && !level.wide && !/recliner/i.test(level.name) ? " · Recliners" : "";
        info.push({ name: `${level.name}${kind}${block} · ${span}`, tier: li + 1, category: level.rows[start].category });
      }
      start = end;
    }
  });

  const model: HallModel = {
    version: 2,
    name,
    sport: "cinema",
    tiers: layout.levels.map((l, i) => ({ id: i + 1, name: l.name })),
    pitch: { length, width },
    seat: { spacing: spacingMax, inset: INSET, aisle: AISLE, eyeHeight: 1.2 },
    shell: {
      shape,
      stands: [{ side: "S", tiers, outerD, roof: { outerD, innerD: 1, outerY: last.topY + 3, innerY: last.topY + 3, thickness: 0.4 } }, null, null, null, null, null, null, null],
      apron: 0,
    },
    sections,
    crowd: { home: ["#2b2d42", "#8d99ae", "#edf2f4", "#ef233c", "#3a86ff"] },
  };
  return { model, sections: info };
}

/** Seats in a model, in the order the viewer numbers them. */
export const modelSeatCount = (m: { sections: Array<{ rows: Array<{ seats: unknown[] }> }> }) =>
  m.sections.reduce((n, s) => n + s.rows.reduce((k, r) => k + r.seats.length, 0), 0);

/** A starting layout to edit: a typical 3-block multiplex screen with the back rows dearer. */
export const SAMPLE_LAYOUT = `Stalls
A: 6 | 12 | 6 : D
B: 6 | 12 | 6 : D
C: 7 | 12 | 7 : C
D: 7 | 12 | 7 : C
E: 7 | 12 | 7 : C
F: 7 | 12 | 7 : C
G: 7 | 12 | 7 : B
H: 7 | 12 | 7 : B
J: 7 | 12 | 7 : B
K: 4 | 10 | 4 : A recliner`;
