/**
 * Pure functions that turn outside data (TMDB, OpenStreetMap, TheSportsDB) into Grandstand rows.
 * No imports, so unit tests run them directly with node --test.
 */
import type { CatalogStadium } from "../catalog/stadiums";

export const slugify = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "x";

/** TMDB image server; sizes go after it (w500, w1280...). */
export const TMDB_IMAGE = "https://image.tmdb.org/t/p";

/** ISO 639-1 code to the language name Indian listings use. */
export const LANGUAGE_NAMES: Record<string, string> = {
  hi: "Hindi", en: "English", te: "Telugu", ta: "Tamil", ml: "Malayalam", kn: "Kannada", mr: "Marathi", bn: "Bengali",
  gu: "Gujarati", pa: "Punjabi", or: "Odia", as: "Assamese", ur: "Urdu", ja: "Japanese", ko: "Korean", zh: "Chinese",
  fr: "French", es: "Spanish", de: "German", it: "Italian",
};

const GENRES: Record<number, string> = {
  28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy", 80: "Crime", 99: "Documentary", 18: "Drama", 10751: "Family",
  14: "Fantasy", 36: "History", 27: "Horror", 10402: "Music", 9648: "Mystery", 10749: "Romance", 878: "Sci-Fi", 10770: "TV Movie",
  53: "Thriller", 10752: "War", 37: "Western",
};

/** CBFC certificates as TMDB lists them for India; anything else maps to UA. */
export function certificate(raw: string | undefined): "U" | "UA" | "UA13+" | "UA16+" | "A" {
  const c = (raw ?? "").toUpperCase().replace(/\s/g, "");
  if (c === "U" || c === "A") return c;
  if (c === "UA7+" || c === "UA") return "UA";
  if (c === "UA13+" || c === "UA16+") return c;
  if (c === "S") return "A";
  return "UA";
}

export interface ListResult { results: Array<{ id: number; title: string; original_language: string; release_date: string; popularity: number; vote_average: number; vote_count: number; overview: string; poster_path: string | null; backdrop_path: string | null; genre_ids: number[]; adult?: boolean }>; total_pages: number }
export interface Details {
  runtime: number | null;
  tagline: string | null;
  spoken_languages?: Array<{ iso_639_1: string }>;
  release_dates?: { results: Array<{ iso_3166_1: string; release_dates: Array<{ certification: string; release_date: string; type: number }> }> };
}

export interface FilmRow {
  tmdbId: number; slug: string; title: string; tagline: string | null; synopsis: string | null; certificate: string; runtime: number | null;
  genres: string[]; languages: string[]; formats: string[]; release: string; rating: number | null; poster: string | null; backdrop: string | null;
  popularity: number; original: string;
}

/** One TMDB list entry plus its details, as a movies row. Exported for tests. */
export function toFilm(m: ListResult["results"][number], d: Details | null): FilmRow {
  const india = d?.release_dates?.results.find((r) => r.iso_3166_1 === "IN")?.release_dates ?? [];
  const cert = india.find((r) => r.certification)?.certification;
  const inRelease = india.find((r) => r.type === 3 || r.type === 2)?.release_date?.slice(0, 10);
  const langs = [m.original_language, ...(d?.spoken_languages ?? []).map((l) => l.iso_639_1)]
    .map((c) => LANGUAGE_NAMES[c])
    .filter((l, i, a): l is string => !!l && a.indexOf(l) === i)
    .slice(0, 4);
  return {
    tmdbId: m.id,
    slug: `${slugify(m.title)}-${m.id}`,
    title: m.title,
    tagline: d?.tagline || null,
    synopsis: m.overview || null,
    certificate: certificate(cert),
    runtime: d?.runtime && d.runtime >= 30 && d.runtime <= 300 ? d.runtime : null,
    genres: m.genre_ids.map((g) => GENRES[g]).filter(Boolean).slice(0, 3),
    languages: langs.length ? langs : ["English"],
    formats: ["2D"],
    release: inRelease || m.release_date || new Date().toISOString().slice(0, 10),
    rating: m.vote_count >= 20 ? Math.round(m.vote_average * 10) : null,
    poster: m.poster_path ? `${TMDB_IMAGE}/w500${m.poster_path}` : null,
    backdrop: m.backdrop_path ? `${TMDB_IMAGE}/w1280${m.backdrop_path}` : null,
    popularity: m.popularity,
    original: m.original_language,
  };
}

export interface OsmElement {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

export interface Cinema {
  externalId: string;
  name: string;
  brand: string | null;
  address: string | null;
  lat: number;
  lon: number;
  screens: number;
  screensKnown: boolean;
  capacity: number | null;
}

/** Chains whose cinemas are multiplexes. */
const MULTIPLEX = /\b(pvr|inox|cinepolis|cinépolis|carnival|miraj|mukta|asian|amb|aaa|wave|movietime|movie time|rajhans|connplex|cinemax|big cinemas|fun cinemas|e-?square|spi|ags|sathyam|jazz|luxe|prasads|allu|gpr)\b/i;

const intTag = (v: string | undefined) => {
  const n = Number.parseInt((v ?? "").replace(/[^0-9]/g, ""), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** One Overpass element as a cinema, or null when it can't be listed (no name, no position). Exported for tests. */
export function toCinema(e: OsmElement): Cinema | null {
  const t = e.tags ?? {};
  const name = (t["name:en"] || t.name || "").trim();
  const lat = e.lat ?? e.center?.lat;
  const lon = e.lon ?? e.center?.lon;
  if (!name || lat == null || lon == null) return null;
  if (t.disused === "yes" || t["disused:amenity"] || t.amenity !== "cinema") return null;
  const brand = (t.brand || t.operator || "").trim() || null;
  const knownScreens = intTag(t.screen) ?? intTag(t.screens);
  const multiplex = MULTIPLEX.test(`${brand ?? ""} ${name}`) || /multiplex|mall/i.test(name);
  const screens = Math.min(16, knownScreens ?? (multiplex ? 4 : 1));
  const street = [t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" ");
  const address = [street, t["addr:suburb"] || t["addr:neighbourhood"], t["addr:city"]].filter(Boolean).join(", ") || null;
  return {
    externalId: `osm:${e.type}/${e.id}`,
    name,
    brand,
    address,
    lat,
    lon,
    screens,
    screensKnown: knownScreens != null,
    capacity: intTag(t.capacity),
  };
}

/** Which hall template a screen gets, and what to call it. Exported for tests. */
export function screenPlan(c: { name: string; brand: string | null; screens: number; capacity: number | null }): Array<{ name: string; template: string }> {
  const label = `${c.brand ?? ""} ${c.name}`;
  if (c.screens <= 1) {
    const cap = c.capacity;
    const template = cap == null ? "hall-single" : cap < 180 ? "hall-s" : cap < 280 ? "hall-m" : cap < 400 ? "hall-l" : cap < 600 ? "hall-xl" : "hall-single";
    return [{ name: "Main screen", template }];
  }
  const plan: Array<{ name: string; template: string }> = [];
  const premium = /\b(pvr|inox|cinepolis|cinépolis)\b/i.test(label);
  for (let i = 1; i <= c.screens; i++) {
    let template = i === 1 ? (/imax|large format|epiq|4dx|icon/i.test(label) ? "hall-xl" : "hall-l") : i % 2 === 0 ? "hall-m" : "hall-s";
    let name = `Screen ${i}`;
    if (premium && c.screens >= 4 && i === c.screens) {
      template = "hall-lounge";
      name = `Screen ${i} · Recliner lounge`;
    } else if (template === "hall-xl") name = `Screen ${i} · Large format`;
    plan.push({ name, template });
  }
  return plan;
}

export interface TsdbEvent {
  idEvent: string;
  strEvent: string;
  strLeague: string;
  strSport: string;
  strHomeTeam: string | null;
  strAwayTeam: string | null;
  strTimestamp: string | null;
  dateEvent: string;
  strTime: string | null;
  strVenue: string | null;
  strCountry: string | null;
  strStatus: string | null;
  strPostponed?: string | null;
}

const norm = (s: string) =>
  s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\b(fc|the|stadium|ground|international|cricket|sports)\b/g, " ").replace(/\s+/g, " ").trim();

/** The catalog stadium a fixture is played at: by ground name, using the home team to tell same-named grounds apart. */
export function matchStadium(e: Pick<TsdbEvent, "strVenue" | "strHomeTeam">, STADIUMS: CatalogStadium[]): CatalogStadium | null {
  const venue = norm(e.strVenue ?? "");
  const home = (e.strHomeTeam ?? "").toLowerCase();
  const byName = venue ? STADIUMS.filter((s) => [s.name, ...(s.aliases ?? [])].some((n) => norm(n) === venue || (venue.length > 6 && norm(n).startsWith(venue)))) : [];
  const byTeam = (list: CatalogStadium[]) => list.filter((s) => s.homeTeams?.some((t) => t.toLowerCase() === home));
  if (byName.length === 1) return byName[0];
  if (byName.length > 1) return byTeam(byName)[0] ?? null;
  // No ground named (common for future fixtures): the home team's ground.
  const team = byTeam(STADIUMS);
  return !venue && team.length === 1 ? team[0] : null;
}

/** Kick-off as a Date (TheSportsDB times are UTC). */
export function kickoff(e: Pick<TsdbEvent, "strTimestamp" | "dateEvent" | "strTime">): Date | null {
  const raw = e.strTimestamp ?? (e.dateEvent && e.strTime ? `${e.dateEvent}T${e.strTime}` : null);
  if (!raw) return null;
  const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(raw) ? raw : `${raw}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

