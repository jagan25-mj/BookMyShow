import Link from "next/link";
import { notFound } from "next/navigation";
import { HallEditor } from "@/components/manage/HallEditor";
import { ShowUpload } from "@/components/manage/ShowUpload";
import { sql } from "@/lib/db";
import { SAMPLE_LAYOUT } from "@/lib/halls/layout";
import { managedCinema, screensOf } from "@/lib/halls/screens";
import { requireRole } from "@/lib/session";

export const metadata = { title: "Cinema" };

/** India date `d` days from today, YYYY-MM-DD. */
const istDay = (d: number) => new Date(Date.now() + 5.5 * 3600_000 + d * 86_400_000).toISOString().slice(0, 10);

export default async function Cinema({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireRole(`/organizer/cinemas/${id}`, "organizer", "admin");
  const cinema = await managedCinema(user, id);
  if (!cinema) notFound();
  const screens = await screensOf(cinema.id);
  const [film] = (await sql`
    select title from movies where source in ('tmdb', 'wikipedia') and release_date <= current_date
     order by popularity desc nulls last limit 1`) as Array<{ title: string }>;
  const example = `${istDay(1)}..${istDay(7)}, ${screens[0]?.name ?? "Screen 1"}, ${film?.title ?? "Film title"}, Hindi, 2D, 10:00 13:30 17:00 21:00, A=350 B=250 C=180`;
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <p className="eyebrow"><Link href="/organizer/cinemas">Your cinemas</Link> · {cinema.city}</p>
      <h1 className="mt-1 font-display text-4xl font-extrabold tracking-tight">{cinema.name}</h1>
      {!cinema.partner_organizer_id && (
        <p className="mt-4 rounded-xl bg-flare/15 px-4 py-3 text-sm">
          This cinema isn&apos;t linked to an organizer, so it still gets sample shows. Link it under Admin, Cinema partners, before uploading its shows.
        </p>
      )}

      <h2 className="mt-10 font-display text-2xl font-bold">Screens</h2>
      <p className="mt-1 text-sm text-muted">Type each hall&apos;s rows as they are on your seat plan. The 3D view people book in is built from it.</p>
      <div className="mt-4 space-y-3">
        {screens.map((s) => (
          <details key={s.id} className="rounded-2xl border border-line bg-card p-5" open={screens.length === 1}>
            <summary className="flex cursor-pointer flex-wrap items-baseline justify-between gap-2">
              <span className="font-semibold">{s.name}</span>
              <span className="text-sm text-muted">
                {s.seat_count} seats · {s.is_approximate ? "typical layout for its size, not yet drawn" : "your layout"} · {s.future_shows} upcoming show{s.future_shows === 1 ? "" : "s"}
              </span>
            </summary>
            <div className="mt-5">
              <HallEditor venueId={cinema.id} screenId={s.id} name={s.name} initial={s.layout?.source ?? SAMPLE_LAYOUT} />
            </div>
          </details>
        ))}
        <details className="rounded-2xl border border-dashed border-line bg-card p-5" open={!screens.length}>
          <summary className="cursor-pointer font-semibold">Add a screen</summary>
          <div className="mt-5">
            <HallEditor venueId={cinema.id} screenId={null} name={`Screen ${screens.length + 1}`} initial={SAMPLE_LAYOUT} />
          </div>
        </details>
      </div>

      <h2 className="mt-12 font-display text-2xl font-bold">Upload your shows</h2>
      <p className="mt-1 text-sm text-muted">Paste a week (or a month) of shows for every screen at once.</p>
      <div className="mt-4 rounded-2xl border border-line bg-card p-5">
        <ShowUpload venueId={cinema.id} example={example} />
      </div>
    </div>
  );
}
