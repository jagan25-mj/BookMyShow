import Link from "next/link";
import { dateTimeLabel, rupees } from "@/lib/format";
import type { EventCard, MovieCard } from "@/lib/queries";

/** The film's poster from TMDB when there is one; otherwise generated art: the title on a colour field. */
export function Poster({ movie, size = "md" }: { movie: Pick<MovieCard, "title" | "poster_hue" | "certificate" | "tagline" | "poster_url">; size?: "md" | "lg" }) {
  const h = movie.poster_hue;
  if (movie.poster_url) {
    return (
      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-2xl bg-ink shadow-[0_10px_30px_-12px_rgba(15,20,36,.6)]">
        {/* eslint-disable-next-line @next/next/no-img-element -- TMDB serves sized images; no optimiser needed */}
        <img src={movie.poster_url} alt={`${movie.title} poster`} loading="lazy" decoding="async" className="h-full w-full object-cover" />
        <span className="absolute left-3 top-3 rounded-md bg-black/60 px-2 py-0.5 text-[11px] font-bold tracking-wide text-white">{movie.certificate}</span>
      </div>
    );
  }
  return (
    <div
      className={`relative flex aspect-[2/3] w-full flex-col justify-end overflow-hidden rounded-2xl p-4 text-white shadow-[0_10px_30px_-12px_rgba(15,20,36,.6)] ${size === "lg" ? "p-6" : ""}`}
      style={{
        background: `radial-gradient(120% 80% at 80% 0%, hsl(${h} 90% 65% / .9), transparent 60%), linear-gradient(160deg, hsl(${h} 70% 30%), hsl(${(h + 40) % 360} 60% 12%))`,
      }}
    >
      <div aria-hidden className="absolute inset-x-0 top-1/3 h-px bg-white/25" />
      <div aria-hidden className="absolute -right-10 top-8 h-40 w-40 rounded-full border border-white/20" />
      <span className="absolute left-3 top-3 rounded-md bg-black/40 px-2 py-0.5 text-[11px] font-bold tracking-wide">{movie.certificate}</span>
      <p className={`font-display font-extrabold leading-[0.95] tracking-tight ${size === "lg" ? "text-4xl" : "text-2xl"}`}>{movie.title}</p>
      {size === "lg" && movie.tagline && <p className="mt-3 text-sm text-white/80">{movie.tagline}</p>}
    </div>
  );
}

export function MovieTile({ movie }: { movie: MovieCard }) {
  return (
    <Link href={`/movies/${movie.slug}`} className="group block" data-testid="movie-tile">
      <div className="transition duration-300 group-hover:-translate-y-1">
        <Poster movie={movie} />
      </div>
      <div className="mt-3">
        <p className="font-semibold leading-tight group-hover:text-brand">{movie.title}</p>
        <p className="mt-1 text-sm text-muted">
          {movie.rating_x10 != null && <span className="font-semibold text-ink">★ {(movie.rating_x10 / 10).toFixed(1)}</span>}
          {movie.rating_x10 != null && " · "}
          {movie.genres.join(", ")}
        </p>
      </div>
    </Link>
  );
}

export function Hero({ hue, image, children }: { hue: number; image?: string; children: React.ReactNode }) {
  return (
    <div
      className="relative overflow-hidden text-white"
      style={{
        background: image
          ? `linear-gradient(90deg, #0f1424 25%, rgb(15 20 36 / .82) 60%, rgb(15 20 36 / .55)), url("${image}") center / cover no-repeat, #0f1424`
          : `radial-gradient(80% 120% at 85% 10%, hsl(${hue} 85% 55% / .55), transparent 60%), linear-gradient(120deg, #0f1424 30%, hsl(${hue} 55% 22%))`,
      }}
    >
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ backgroundImage: "repeating-linear-gradient(90deg, #fff 0 1px, transparent 1px 48px)" }} />
      <div className="relative mx-auto max-w-6xl px-5 py-12">{children}</div>
    </div>
  );
}

export function EventTile({ event }: { event: EventCard }) {
  const h = event.hero_hue;
  return (
    <Link href={`/events/${event.slug}`} className="group block overflow-hidden rounded-2xl border border-line bg-card transition hover:-translate-y-1 hover:shadow-lg" data-testid="event-tile">
      <div
        className="relative flex aspect-[16/9] items-end p-4 text-white"
        style={{ background: `radial-gradient(90% 90% at 90% 0%, hsl(${h} 90% 60% / .8), transparent 65%), linear-gradient(135deg, hsl(${h} 60% 25%), #0f1424)` }}
      >
        <span className="absolute left-3 top-3 rounded-full bg-black/35 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider">{event.category}</span>
        {event.status === "sold_out" && <span className="absolute right-3 top-3 rounded-full bg-bad px-2.5 py-0.5 text-[11px] font-semibold">Sold out</span>}
        <p className="font-display text-xl font-bold leading-tight">{event.title}</p>
      </div>
      <div className="space-y-1 p-4 text-sm">
        {event.competition && <p className="text-xs font-semibold uppercase tracking-wide text-brand">{event.competition}</p>}
        <p className="font-medium">{dateTimeLabel(event.starts_at)}</p>
        <p className="text-muted">
          {event.venue_name}, {event.city}
        </p>
        <p className="pt-1 font-semibold">From {rupees(event.min_price)}</p>
      </div>
    </Link>
  );
}

export function Rail({ title, href, children }: { title: string; href?: string; children: React.ReactNode }) {
  return (
    <section className="mx-auto mt-12 max-w-6xl px-5">
      <div className="mb-5 flex items-end justify-between gap-4">
        <h2 className="font-display text-2xl font-bold tracking-tight">{title}</h2>
        {href && (
          <Link href={href} className="shrink-0 whitespace-nowrap text-sm font-semibold text-brand hover:underline">
            See all →
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}
