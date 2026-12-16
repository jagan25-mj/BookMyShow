import Link from "next/link";
import { MovieTile } from "@/components/Cards";
import { cityLoading, refreshSoon } from "@/lib/live/refresh";
import { currentCity, moviesNowShowing } from "@/lib/queries";

export const metadata = { title: "Movies" };

const LANGUAGES = ["Hindi", "English", "Telugu", "Tamil", "Kannada", "Malayalam", "Marathi", "Bengali"];
const GENRES = ["Action", "Drama", "Thriller", "Comedy", "Romance", "Family", "Horror", "Sci-Fi", "Animation", "Crime", "Fantasy"];

export default async function Movies({ searchParams }: { searchParams: Promise<{ language?: string; genre?: string }> }) {
  const sp = await searchParams;
  const language = LANGUAGES.includes(sp.language ?? "") ? sp.language : undefined;
  const genre = GENRES.includes(sp.genre ?? "") ? sp.genre : undefined;
  const city = await currentCity();
  refreshSoon(city.slug);
  const movies = await moviesNowShowing(city.slug, { language, genre });
  const link = (k: "language" | "genre", v?: string) => {
    const p = new URLSearchParams();
    const next = { language, genre, [k]: v };
    if (next.language) p.set("language", next.language);
    if (next.genre) p.set("genre", next.genre);
    const s = p.toString();
    return `/movies${s ? `?${s}` : ""}`;
  };
  const Filter = ({ k, values, current }: { k: "language" | "genre"; values: string[]; current?: string }) => (
    <div className="flex flex-wrap gap-2">
      <Link href={link(k)} className={`chip ${!current ? "border-brand bg-brand-soft text-brand" : ""}`}>All</Link>
      {values.map((v) => (
        <Link key={v} href={link(k, v)} aria-current={current === v ? "true" : undefined} className={`chip ${current === v ? "border-brand bg-brand-soft text-brand" : "hover:border-ink"}`}>
          {v}
        </Link>
      ))}
    </div>
  );
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <p className="eyebrow">{city.name}</p>
      <h1 className="mt-1 font-display text-4xl font-extrabold tracking-tight">Movies</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted">Films now in release in India, at real cinemas in {city.name}.</p>
      <div className="mt-6 space-y-3">
        <Filter k="language" values={LANGUAGES} current={language} />
        <Filter k="genre" values={GENRES} current={genre} />
      </div>
      {movies.length ? (
        <div className="mt-8 grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
          {movies.map((m) => <MovieTile key={m.id} movie={m} />)}
        </div>
      ) : (
        <p className="mt-10 rounded-2xl border border-dashed border-line p-10 text-center text-muted">
          {cityLoading(city.slug) && !language && !genre
            ? `Finding cinemas and showtimes in ${city.name}. Refresh in a minute.`
            : `No films match in ${city.name}. Clear a filter or pick another city.`}
        </p>
      )}
    </div>
  );
}
