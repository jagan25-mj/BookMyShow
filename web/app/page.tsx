import Link from "next/link";
import { cookies } from "next/headers";
import { AppPromo } from "@/components/AppPromo";
import { EventTile, Hero, MovieTile, Rail } from "@/components/Cards";
import { LocateMe } from "@/components/LocateMe";
import { cityLoading, refreshSoon } from "@/lib/live/refresh";
import { currentCity, liveEvents, moviesNowShowing, venuesIn } from "@/lib/queries";

export default async function Home() {
  const city = await currentCity();
  refreshSoon(city.slug);
  const [movies, local, everywhere, venues, jar] = await Promise.all([moviesNowShowing(city.slug), liveEvents(city.slug), liveEvents(null), venuesIn(city.slug), cookies()]);
  const events = local.length ? local : everywhere;
  const cinemas = venues.filter((v) => v.kind === "cinema").length;
  const stadiums = venues.filter((v) => v.kind === "stadium");
  const located = jar.has("city_km");
  return (
    <>
      <Hero hue={262}>
        <p className="eyebrow flex flex-wrap items-center gap-x-4 gap-y-1 text-white/60">
          <span>Now in {city.name}</span>
          {!located && <LocateMe className="normal-case tracking-normal text-flare" label="Find shows near me" />}
        </p>
        <h1 className="mt-3 max-w-3xl font-display text-4xl font-extrabold leading-[1.02] tracking-tight sm:text-6xl">
          Sit in your seat <span className="text-flare">before</span> you book it.
        </h1>
        <p className="mt-5 max-w-xl text-lg text-white/75">
          Movies, matches and concerts with a 3D seat map: pick a seat, look at the screen or the pitch from it, then book.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/movies" className="btn bg-flare text-ink hover:bg-white">Browse movies</Link>
          <Link href="/events" className="btn border border-white/30 text-white hover:border-white">Sports &amp; live events</Link>
        </div>
      </Hero>

      <Rail title={`Movies in ${city.name}`} href="/movies">
        {movies.length ? (
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
            {movies.slice(0, 5).map((m) => <MovieTile key={m.id} movie={m} />)}
          </div>
        ) : (
          <p className="rounded-2xl border border-dashed border-line p-8 text-center text-muted">
            {cityLoading(city.slug) || !cinemas
              ? `Finding cinemas and showtimes in ${city.name}. Refresh in a minute.`
              : `No shows in ${city.name} right now. Try another city.`}
          </p>
        )}
      </Rail>

      <Rail title={local.length ? `Sports & live in ${city.name}` : "Sports & live across India"} href="/events">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {events.slice(0, 6).map((e) => <EventTile key={e.id} event={e} />)}
        </div>
      </Rail>

      {(cinemas > 0 || stadiums.length > 0) && (
        <Rail title={`Venues in ${city.name}`} href="/venues">
          <p className="text-sm text-muted">
            {cinemas} cinema{cinemas === 1 ? "" : "s"} from OpenStreetMap
            {stadiums.length ? ` and ${stadiums.length} stadium${stadiums.length === 1 ? "" : "s"}: ${stadiums.map((s) => `${s.name} (${s.capacity?.toLocaleString("en-IN")} seats)`).join(", ")}` : ""}.
          </p>
        </Rail>
      )}

      <section className="mx-auto mt-16 grid max-w-6xl gap-4 px-5 sm:grid-cols-3">
        {[
          ["Look before you book", "Every venue is a 3D model. Click a seat to see the screen, pitch or stage from it."],
          ["Your seats are held", "Seats you pick are held for you for 10 minutes while you finish, so nobody else can take them."],
          ["Tickets on your phone", "Each seat gets its own QR ticket, scanned once at the gate."],
        ].map(([t, d]) => (
          <div key={t} className="rounded-2xl border border-line bg-card p-6">
            <p className="font-display text-lg font-bold">{t}</p>
            <p className="mt-2 text-sm text-muted">{d}</p>
          </div>
        ))}
      </section>

      <AppPromo />
    </>
  );
}
