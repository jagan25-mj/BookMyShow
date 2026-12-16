"use client";

import { useActionState } from "react";
import { createShows, type FormState } from "@/app/actions/manage";

/** A cinema's real showtimes for one screen and one day. */
export function NewShowsForm({
  orgs,
  screens,
  films,
}: {
  orgs: Array<{ id: string; name: string }>;
  screens: Array<{ id: string; name: string; venue: string; city: string; seat_count: number }>;
  films: Array<{ id: string; title: string; languages: string[] }>;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(createShows, undefined);
  const L = ({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) => (
    <label className="block">
      <span className="mb-1 block text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
  return (
    <form action={action} className="mt-6 space-y-5 rounded-2xl border border-line bg-card p-6" data-testid="new-shows">
      <L label="Organizer">
        <select name="organizerId" className="field" required>{orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
      </L>
      <L label="Screen">
        <select name="screenId" className="field" required>
          {screens.map((s) => <option key={s.id} value={s.id}>{s.city}: {s.venue} · {s.name} ({s.seat_count} seats)</option>)}
        </select>
      </L>
      <L label="Film">
        <select name="movieId" className="field" required>
          {films.map((f) => <option key={f.id} value={f.id}>{f.title} ({f.languages.join(", ")})</option>)}
        </select>
      </L>
      <div className="grid gap-4 sm:grid-cols-3">
        <L label="Language"><input name="language" required defaultValue="Hindi" maxLength={30} className="field" /></L>
        <L label="Format">
          <select name="format" className="field">{["2D", "3D", "IMAX 2D", "IMAX 3D", "4DX"].map((f) => <option key={f}>{f}</option>)}</select>
        </L>
        <L label="Date"><input name="date" type="date" required className="field" /></L>
      </div>
      <L label="Show times (India time)" hint="24-hour times separated by commas, e.g. 10:15, 13:40, 19:00, 22:30">
        <input name="times" required placeholder="10:15, 13:40, 19:00, 22:30" className="field" />
      </L>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Ticket prices (₹)</legend>
        <div className="grid grid-cols-3 gap-3">
          {[["A", "Prime", 300], ["B", "Classic", 220], ["C", "Value", 150]].map(([c, label, v]) => (
            <L key={c} label={String(label)}><input name={`price${c}`} type="number" min={0} step={1} defaultValue={v} className="field" required /></L>
          ))}
        </div>
      </fieldset>
      {state?.error && <p className="rounded-lg bg-bad/10 px-3 py-2 text-sm text-bad" role="alert">{state.error}</p>}
      {state?.ok && <p className="rounded-lg bg-ok/10 px-3 py-2 text-sm text-ok" role="status">{state.ok}</p>}
      <button className="btn-primary w-full py-3" disabled={pending}>{pending ? "Adding shows…" : "Add shows"}</button>
    </form>
  );
}
