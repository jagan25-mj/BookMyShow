import { refreshSources } from "@/app/actions/manage";
import { sql } from "@/lib/db";
import { dateTimeLabel } from "@/lib/format";
import { tmdbEnabled } from "@/lib/live/tmdb";

/** Admin panel: where live data comes from, when each source was last read, and a way to read it again. */
export async function DataSources({ city }: { city: { slug: string; name: string } }) {
  const rows = (await sql`select key, synced_at, ok, note from sync_state order by key`) as Array<{ key: string; synced_at: string; ok: boolean; note: string | null }>;
  const btn = "btn-ghost py-1.5 text-sm";
  return (
    <section className="mt-10" aria-labelledby="sources">
      <h2 id="sources" className="font-display text-2xl font-bold">Live data</h2>
      <ul className="mt-3 space-y-1 text-sm text-muted">
        <li>Films: TMDB {tmdbEnabled() ? "(key set)" : "(no TMDB_API_KEY: showing Wikipedia's release list, without posters)"}</li>
        <li>Cinemas: OpenStreetMap through the Overpass API, per city, weekly</li>
        <li>Stadiums: Wikipedia capacities, built into the site</li>
        <li>Fixtures: TheSportsDB {process.env.THESPORTSDB_KEY ? "(own key)" : "(free key)"}, every 6 hours</li>
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        {[["movies", "Reload films"], ["fixtures", "Reload fixtures"], ["city", `Reload ${city.name} cinemas and shows`]].map(([what, label]) => (
          <form key={what} action={refreshSources}>
            <input type="hidden" name="what" value={what} />
            <input type="hidden" name="city" value={city.slug} />
            <button className={btn}>{label}</button>
          </form>
        ))}
      </div>
      <div className="mt-4 overflow-x-auto rounded-2xl border border-line bg-card">
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-muted"><tr><th className="p-3">Source</th><th className="p-3">Last read</th><th className="p-3">Result</th></tr></thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r.key}>
                <td className="p-3 font-medium">{r.key}</td>
                <td className="p-3 whitespace-nowrap">{dateTimeLabel(r.synced_at)}</td>
                <td className={`p-3 ${r.ok ? "" : "text-bad"}`}>{r.ok ? "" : "Failed: "}{r.note}</td>
              </tr>
            ))}
            {!rows.length && <tr><td className="p-3 text-muted" colSpan={3}>Nothing read yet: sources load when people browse.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
