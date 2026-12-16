/**
 * A cinema's week of shows, pasted as plain lines (or a CSV export), one line per film per
 * screen. Pure functions with no imports, so unit tests run them with node --test.
 *
 *   2026-12-18..2026-12-24, Screen 1, Dhurandhar, Hindi, 2D, 10:00 13:30 17:00 21:00, A=350 B=250 C=180
 *
 * Fields: dates (one day, or first..last), screen name, film title, language, format, show times
 * (24-hour, India time) and prices in rupees by category (one number for every seat, or A=…).
 * A category without a price costs the same as the next dearer one given.
 */

export const FORMATS = ["2D", "3D", "IMAX 2D", "IMAX 3D", "4DX"] as const;
export type Format = (typeof FORMATS)[number];

export interface UploadShow {
  /** India date, YYYY-MM-DD. */
  date: string;
  /** India time, HH:MM. */
  time: string;
  screenId: string;
  movieId: string;
  language: string;
  format: Format;
  /** Rupees by category A..D. */
  prices: [number, number, number, number];
  line: number;
}

export const UPLOAD_LIMITS = { lines: 200, days: 31, timesPerDay: 8, shows: 1500 } as const;

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** Splits a line on commas, or on tabs when pasted from a spreadsheet. */
function fields(line: string): string[] {
  const sep = line.includes("\t") ? "\t" : ",";
  return line.split(sep).map((f) => f.trim().replace(/^"(.*)"$/, "$1").trim());
}

function days(spec: string): string[] | string {
  const m = /^(\d{4}-\d{2}-\d{2})(?:\s*\.\.\s*(\d{4}-\d{2}-\d{2}))?$/.exec(spec);
  if (!m) return `"${spec}" isn't a date like 2026-12-18 or 2026-12-18..2026-12-24`;
  const first = Date.parse(`${m[1]}T00:00:00Z`);
  const last = Date.parse(`${m[2] ?? m[1]}T00:00:00Z`);
  if (Number.isNaN(first) || Number.isNaN(last) || new Date(first).toISOString().slice(0, 10) !== m[1]) return `"${spec}" isn't a real date`;
  if (last < first) return "the last date is before the first";
  const n = (last - first) / 86_400_000 + 1;
  if (n > UPLOAD_LIMITS.days) return `a line can cover at most ${UPLOAD_LIMITS.days} days`;
  return Array.from({ length: n }, (_, i) => new Date(first + i * 86_400_000).toISOString().slice(0, 10));
}

function prices(spec: string): [number, number, number, number] | string {
  const cats = ["A", "B", "C", "D"] as const;
  if (/^\d{1,6}$/.test(spec)) {
    const p = Number(spec);
    return [p, p, p, p];
  }
  const got: Partial<Record<(typeof cats)[number], number>> = {};
  for (const t of spec.split(/[\s;/]+/).filter(Boolean)) {
    const m = /^([abcd])\s*=\s*(\d{1,6})$/i.exec(t);
    if (!m) return `"${t}" isn't a price like A=350`;
    got[m[1].toUpperCase() as (typeof cats)[number]] = Number(m[2]);
  }
  if (!Object.keys(got).length) return "give a price, such as 200 or A=350 B=250";
  const out: number[] = [];
  let carry = got.A ?? got.B ?? got.C ?? got.D!;
  for (const c of cats) {
    carry = got[c] ?? carry;
    out.push(carry);
  }
  return out as [number, number, number, number];
}

/** The one screen or film a typed name means, or why not. */
function pick<T extends { id: string; name: string }>(list: T[], typed: string, what: string): T | string {
  const q = norm(typed);
  if (!q) return `name the ${what}`;
  const exact = list.filter((x) => norm(x.name) === q);
  if (exact.length === 1) return exact[0];
  const starts = list.filter((x) => norm(x.name).startsWith(q));
  if (starts.length === 1) return starts[0];
  if (exact.length > 1 || starts.length > 1) return `"${typed}" matches more than one ${what}; give the full name`;
  return `no ${what} called "${typed}"`;
}

/**
 * Reads pasted show lines against the cinema's screens and the films on release. Returns the
 * shows, or every line's problem at once so they can all be fixed in one go.
 */
export function parseShowUpload(
  text: string,
  ctx: { screens: Array<{ id: string; name: string }>; films: Array<{ id: string; title: string }> },
): { ok: true; shows: UploadShow[] } | { ok: false; errors: string[] } {
  const films = ctx.films.map((f) => ({ id: f.id, name: f.title }));
  const lines = text.replace(/\r/g, "").split("\n");
  const shows: UploadShow[] = [];
  const errors: string[] = [];
  let counted = 0;
  for (const [i, raw] of lines.entries()) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || /^dates?\s*[,\t]/i.test(line)) continue; // blank, comment or header row
    if (++counted > UPLOAD_LIMITS.lines) {
      errors.push(`Line ${i + 1}: paste at most ${UPLOAD_LIMITS.lines} lines at a time.`);
      break;
    }
    const f = fields(line);
    const at = `Line ${i + 1}`;
    if (f.length !== 7) {
      errors.push(`${at}: expected 7 fields (dates, screen, film, language, format, times, prices) and found ${f.length}.`);
      continue;
    }
    const [dSpec, screenName, filmName, language, formatSpec, timeSpec, priceSpec] = f;
    const d = days(dSpec);
    const screen = pick(ctx.screens, screenName, "screen");
    const film = pick(films, filmName, "film");
    const format = FORMATS.find((x) => norm(x) === norm(formatSpec));
    const times = timeSpec.split(/[\s;/]+/).filter(Boolean).map((t) => (/^\d:\d{2}$/.test(t) ? `0${t}` : t));
    const badTime = times.find((t) => !/^([01]\d|2[0-3]):[0-5]\d$/.test(t));
    const p = prices(priceSpec);
    const problems = [
      typeof d === "string" ? d : null,
      typeof screen === "string" ? screen : null,
      typeof film === "string" ? film : null,
      language.length < 2 || language.length > 30 ? "give the language, such as Hindi" : null,
      format ? null : `the format is one of ${FORMATS.join(", ")}`,
      !times.length ? "add at least one show time" : badTime ? `"${badTime}" isn't a 24-hour time like 13:30` : times.length > UPLOAD_LIMITS.timesPerDay ? `at most ${UPLOAD_LIMITS.timesPerDay} shows a day on one line` : null,
      typeof p === "string" ? p : null,
    ].filter(Boolean);
    if (problems.length) {
      errors.push(`${at}: ${problems.join("; ")}.`);
      continue;
    }
    for (const date of d as string[]) {
      for (const time of [...new Set(times)].sort()) {
        shows.push({ date, time, screenId: (screen as { id: string }).id, movieId: (film as { id: string }).id, language, format: format!, prices: p as UploadShow["prices"], line: i + 1 });
      }
    }
  }
  // Two lines can't put shows on one screen at overlapping times; same start is a clear mistake.
  const seen = new Map<string, number>();
  for (const s of shows) {
    const k = `${s.screenId} ${s.date} ${s.time}`;
    const other = seen.get(k);
    if (other !== undefined && other !== s.line) errors.push(`Lines ${other} and ${s.line} both start a show on the same screen at ${s.time} on ${s.date}.`);
    else seen.set(k, s.line);
  }
  if (!errors.length && !shows.length) errors.push("Paste at least one line of shows.");
  if (shows.length > UPLOAD_LIMITS.shows) errors.push(`That's ${shows.length} shows; upload at most ${UPLOAD_LIMITS.shows} at a time.`);
  return errors.length ? { ok: false, errors: [...new Set(errors)] } : { ok: true, shows };
}
