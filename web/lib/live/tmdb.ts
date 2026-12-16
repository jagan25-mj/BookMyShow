import { sql } from "@/lib/db";
import { fetchJson, pool, slugify } from "./http";
import { toFilm, type Details, type FilmRow, type ListResult } from "./parse";
import { fresh, runOnce } from "./sync-state";

/**
 * Films now showing and coming soon in India, from TMDB (The Movie Database). Needs the site
 * owner's own free key in TMDB_API_KEY: either the v3 "API key" or the v4 "API read access
 * token" works. Without it, a short list of real recent releases (from Wikipedia) is used.
 */
const API = "https://api.themoviedb.org/3";
export { TMDB_IMAGE } from "./parse";

export const tmdbEnabled = () => !!(process.env.TMDB_API_KEY ?? "").trim();

function get<T>(path: string, params: Record<string, string | number> = {}): Promise<T> {
  const key = (process.env.TMDB_API_KEY ?? "").trim();
  const q = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  const bearer = key.startsWith("eyJ"); // v4 read access tokens are JWTs
  if (!bearer) q.set("api_key", key);
  return fetchJson<T>(`${API}${path}?${q}`, { headers: bearer ? { Authorization: `Bearer ${key}` } : {}, timeoutMs: 15_000 });
}

async function upsert(films: FilmRow[]): Promise<void> {
  for (const f of films) {
    const hue = f.tmdbId % 360;
    await sql`
      insert into movies (slug, title, tagline, synopsis, certificate, runtime_min, genres, languages, formats, release_date, rating_x10,
                          poster_hue, is_featured, tmdb_id, poster_url, backdrop_url, popularity, original_language, source)
      values (${f.slug}, ${f.title}, ${f.tagline}, ${f.synopsis}, ${f.certificate}, ${f.runtime}, ${f.genres}, ${f.languages}, ${f.formats},
              ${f.release}, ${f.rating}, ${hue}, false, ${f.tmdbId}, ${f.poster}, ${f.backdrop}, ${f.popularity}, ${f.original}, 'tmdb')
      on conflict (tmdb_id) do update set title = excluded.title, tagline = excluded.tagline, synopsis = excluded.synopsis,
        certificate = excluded.certificate, runtime_min = coalesce(excluded.runtime_min, movies.runtime_min), genres = excluded.genres,
        languages = excluded.languages, release_date = excluded.release_date, rating_x10 = excluded.rating_x10, poster_url = excluded.poster_url,
        backdrop_url = excluded.backdrop_url, popularity = excluded.popularity`;
  }
  // The most popular few lead the home page.
  await sql`update movies set is_featured = (tmdb_id in (select tmdb_id from movies where source = 'tmdb' and release_date <= current_date
                                                         order by popularity desc nulls last limit 6))
             where source = 'tmdb'`;
}

/** Real releases (Wikipedia's 2026 Hindi and Telugu film lists), used until TMDB is set up. */
const FALLBACK: Array<{ title: string; release: string; languages: string[]; director: string; cast: string }> = [
  { title: "Eetha", release: "2026-12-04", languages: ["Hindi"], director: "Laxman Utekar", cast: "Shraddha Kapoor, Randeep Hooda" },
  { title: "Maatrubhumi: May War Rest in Peace", release: "2026-12-04", languages: ["Hindi"], director: "Apoorva Lakhia", cast: "Salman Khan, Chitrangada Singh" },
  { title: "3 Monkeys", release: "2026-12-04", languages: ["Hindi"], director: "Abbas–Mustan", cast: "Arjun Rampal, Vishal Jethwa" },
  { title: "Mr. and Mrs. Grey", release: "2026-12-11", languages: ["Hindi"], director: "Ankur Pajni, Vishal Mishra", cast: "Vivek Oberoi, Nithya Menen" },
  { title: "Pyaade", release: "2026-12-11", languages: ["Hindi"], director: "Shekhar S. Jha", cast: "Jimmy Sheirgill, Adhyayan Suman" },
  { title: "Yeh Prem Mol Liya", release: "2026-11-27", languages: ["Hindi"], director: "Sooraj Barjatya", cast: "Ayushmann Khurrana, Sharvari" },
  { title: "Vrushakarma", release: "2026-12-04", languages: ["Telugu"], director: "Karthik Varma Dandu", cast: "Naga Chaitanya, Meenakshi Chaudhary" },
  { title: "Alias Rukmini", release: "2026-12-04", languages: ["Telugu"], director: "Murali Kanth Devasoth", cast: "Nithiin, Aafiya Sayed" },
  { title: "Legacy", release: "2026-12-04", languages: ["Telugu"], director: "Saikiran Reddy Daida", cast: "Vishwak Sen, Ekta Rathod" },
  { title: "Mysaa", release: "2026-11-27", languages: ["Telugu"], director: "Rawindra Pulle", cast: "Rashmika Mandanna, Guru Somasundaram" },
  { title: "Pocket Rockkets", release: "2026-12-11", languages: ["Telugu"], director: "Rudra Atri", cast: "Trinadh Varma, Nirmal" },
  { title: "Alcohol", release: "2026-12-18", languages: ["Telugu"], director: "Meher Tej", cast: "Allari Naresh, Ruhani Sharma" },
  { title: "King", release: "2026-12-24", languages: ["Hindi"], director: "Siddharth Anand", cast: "Shah Rukh Khan, Deepika Padukone" },
  { title: "Dada", release: "2026-12-24", languages: ["Telugu"], director: "Gopichand Malineni", cast: "Nandamuri Balakrishna, Kajal Aggarwal" },
];

async function fallback(): Promise<string> {
  for (const f of FALLBACK) {
    const slug = `${slugify(f.title)}-${f.release.slice(0, 4)}`;
    await sql`
      insert into movies (slug, title, synopsis, certificate, runtime_min, genres, languages, formats, release_date, poster_hue, source)
      values (${slug}, ${f.title}, ${`Directed by ${f.director}. Starring ${f.cast}.`}, 'UA', null, '{}', ${f.languages}, '{2D}', ${f.release},
              ${(f.title.length * 37) % 360}, 'wikipedia')
      on conflict (slug) do nothing`;
  }
  return `no TMDB_API_KEY: ${FALLBACK.length} films from Wikipedia's 2026 release lists (no posters)`;
}

/** Refreshes the film list every 6 hours. */
export async function syncMovies(force = false): Promise<void> {
  if (!force && (await fresh("movies", 6 * 3600_000, 20 * 60_000))) return;
  await runOnce("movies", async () => {
    if (!tmdbEnabled()) return fallback();
    const seen = new Map<number, ListResult["results"][number]>();
    for (const list of ["now_playing", "upcoming"] as const) {
      for (let page = 1; page <= 3; page++) {
        const r = await get<ListResult>(`/movie/${list}`, { region: "IN", language: "en-IN", page });
        for (const m of r.results) if (!m.adult) seen.set(m.id, m);
        if (page >= r.total_pages) break;
      }
    }
    // Indian-language films first, then the most popular of the rest; at most 60.
    const indian = new Set(["hi", "te", "ta", "ml", "kn", "mr", "bn", "gu", "pa", "or"]);
    const picked = [...seen.values()]
      .sort((a, b) => Number(indian.has(b.original_language)) - Number(indian.has(a.original_language)) || b.popularity - a.popularity)
      .slice(0, 60);
    const films = await pool(picked, 6, async (m) => {
      const d = await get<Details>(`/movie/${m.id}`, { append_to_response: "release_dates", language: "en-IN" }).catch(() => null);
      return toFilm(m, d);
    });
    await upsert(films);
    // Once TMDB works, the fallback list is retired (films that have shows keep them).
    await sql`delete from movies m where m.source = 'wikipedia' and not exists (select 1 from events e where e.movie_id = m.id)`;
    return `${films.length} films from TMDB (now playing and upcoming in India)`;
  });
}
