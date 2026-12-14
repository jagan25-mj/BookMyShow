import Link from "next/link";
import { AppPromo } from "@/components/AppPromo";
import { EventTile, Hero, MovieTile, Rail } from "@/components/Cards";
import { currentCity, liveEvents, moviesNowShowing } from "@/lib/queries";

export default async function Home() {
  const city = await currentCity();
  const [movies, local, everywhere] = await Promise.all([moviesNowShowing(city.slug), liveEvents(city.slug), liveEvents(null)]);
  const events = local.length ? local : everywhere;
  return (
    <>
      <Hero hue={262}>
        <p className="eyebrow text-white/60">Now in {city.name}</p>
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
          <p className="rounded-2xl border border-dashed border-line p-8 text-center text-muted">No shows in {city.name} right now. Try another city.</p>
        )}
      </Rail>

      <Rail title={local.length ? `Sports & live in ${city.name}` : "Sports & live across India"} href="/events">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {events.slice(0, 6).map((e) => <EventTile key={e.id} event={e} />)}
        </div>
      </Rail>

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
