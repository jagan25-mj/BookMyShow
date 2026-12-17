"use client";

import { useActionState, useMemo, useState } from "react";
import { saveHallLayout, type LayoutState } from "@/app/actions/cinemas";
import { buildHall, parseLayout } from "@/lib/halls/layout";

const COLORS: Record<string, string> = { A: "#D55E00", B: "#E69F00", C: "#56B4E9", D: "#009E73" };

/** Top-down drawing of a hall from its layout, screen at the top, as the theatre types it. */
function Plan({ text }: { text: string }) {
  const r = useMemo(() => parseLayout(text), [text]);
  if (!r.ok) return <p className="rounded-lg bg-bad/10 px-3 py-2 text-sm text-bad" role="alert">{r.error}</p>;
  const { model, sections } = buildHall(r.layout, "");
  const seats = model.sections.flatMap((s, i) => s.rows.flatMap((row) => row.seats.map((t) => ({ x: t[1], z: t[3], c: sections[i].category, label: `${row.label}${t[0]}` }))));
  const rowsAt = new Map<number, string>();
  model.sections.forEach((s) => s.rows.forEach((row) => rowsAt.set(row.seats[0][3], row.label ?? String(row.n))));
  const half = model.pitch.length / 2;
  const zs = seats.map((s) => s.z);
  const z0 = Math.min(...zs) - 3;
  const z1 = Math.max(...zs) + 1;
  const counts = sections.reduce<Record<string, number>>((m, s, i) => {
    const n = model.sections[i].rows.reduce((k, row) => k + row.seats.length, 0);
    m[s.category] = (m[s.category] ?? 0) + n;
    return m;
  }, {});
  return (
    <div>
      <svg viewBox={`${-half - 1.5} ${z0} ${2 * half + 3} ${z1 - z0}`} className="w-full rounded-xl bg-ink" role="img" aria-label={`Hall plan: ${seats.length} seats`}>
        <rect x={-half * 0.8} y={z0 + 0.6} width={half * 1.6} height={0.5} rx={0.2} fill="#e8e6ff" />
        <text x={0} y={z0 + 2.2} fontSize={0.8} fill="#9aa0b5" textAnchor="middle">SCREEN</text>
        {[...rowsAt].map(([z, label]) => (
          <text key={`${z}-${label}`} x={-half - 0.6} y={z + 0.25} fontSize={0.6} fill="#9aa0b5" textAnchor="middle">{label}</text>
        ))}
        {seats.map((s, i) => (
          <rect key={i} x={s.x - 0.22} y={s.z - 0.3} width={0.44} height={0.5} rx={0.1} fill={COLORS[s.c]}>
            <title>{s.label}</title>
          </rect>
        ))}
      </svg>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span className="font-semibold text-ink">{seats.length} seats</span>
        {Object.entries(counts).sort().map(([c, n]) => (
          <span key={c} className="inline-flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: COLORS[c] }} /> {c}: {n}
          </span>
        ))}
      </p>
    </div>
  );
}

/**
 * Draws a screen's real seat layout as text, with a live plan beside it. Saving builds the hall's
 * 3D model from it; a redrawn screen replaces the old one for shows still to come.
 */
export function HallEditor({ venueId, screenId, name, initial }: { venueId: string; screenId: string | null; name: string; initial: string }) {
  const [state, action, pending] = useActionState<LayoutState, FormData>(saveHallLayout, undefined);
  const [text, setText] = useState(initial);
  return (
    <form action={action} className="grid gap-5 lg:grid-cols-2" data-testid="hall-editor">
      <input type="hidden" name="venueId" value={venueId} />
      {screenId && <input type="hidden" name="screenId" value={screenId} />}
      <div className="space-y-3">
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Screen name</span>
          <input name="name" defaultValue={name} required maxLength={40} className="field" placeholder="Screen 1" />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Rows, front (screen) to back</span>
          <textarea name="layout" value={text} onChange={(e) => setText(e.target.value)} rows={16} spellCheck={false} className="field font-mono text-sm" />
        </label>
        <details className="text-xs text-muted">
          <summary className="cursor-pointer font-medium text-ink">How to write a row</summary>
          <ul className="mt-2 list-disc space-y-1 pl-4">
            <li><code>A: 7 | 12 | 7 : C</code> is row A with 7, 12 and 7 seats between two aisles, priced in category C.</li>
            <li><code>.</code> is one empty seat space, such as a pillar or a wheelchair space: <code>B: 3 . 3 | 12 | 7</code>.</li>
            <li><code>-</code> leaves a block empty in that row: <code>C: - | 12 | 7</code>.</li>
            <li>Categories run from A (dearest) to D; a row without one is C. Seats are numbered from the left as you face the screen.</li>
            <li>Add <code>recliner</code> after the category for a row of recliners: <code>P: 4 | 10 | 4 : A recliner</code>.</li>
            <li>A line without a colon starts a level, such as <code>Balcony</code>; write <code>Recliners (wide seats)</code> for recliners.</li>
          </ul>
        </details>
      </div>
      <div className="space-y-3">
        <span className="block text-sm font-medium">Plan</span>
        <Plan text={text} />
        {state?.error && <p className="rounded-lg bg-bad/10 px-3 py-2 text-sm text-bad" role="alert">{state.error}</p>}
        {state?.ok && <p className="rounded-lg bg-ok/10 px-3 py-2 text-sm text-ok" role="status">{state.ok}</p>}
        <button className="btn-primary w-full py-3" disabled={pending}>{pending ? "Saving…" : screenId ? "Save layout" : "Add screen"}</button>
        {screenId && <p className="text-xs text-muted">Saving replaces this screen: upcoming shows nobody has booked move to the new layout, and sample shows are taken down. Shows with bookings stay on the old layout.</p>}
      </div>
    </form>
  );
}
