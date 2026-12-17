"use client";

import { useActionState } from "react";
import { uploadCinemaShows, type UploadState } from "@/app/actions/cinemas";

/** A cinema pastes its week of shows, one line per film per screen, from a spreadsheet or by hand. */
export function ShowUpload({ venueId, example }: { venueId: string; example: string }) {
  const [state, action, pending] = useActionState<UploadState, FormData>(uploadCinemaShows, undefined);
  return (
    <form action={action} className="space-y-3" data-testid="show-upload">
      <input type="hidden" name="venueId" value={venueId} />
      <label className="block">
        <span className="mb-1 block text-sm font-medium">Shows, one line per film per screen</span>
        <textarea name="shows" rows={10} spellCheck={false} className="field font-mono text-sm" placeholder={example} />
      </label>
      <p className="text-xs text-muted">
        Fields: dates (a day, or first..last), screen, film, language, format (2D, 3D, IMAX 2D, IMAX 3D, 4DX), 24-hour India times, and prices in rupees:
        one number for every seat, or by category like <code>A=350 B=250 C=180</code>. Paste straight from a spreadsheet, or type commas.
        For each screen and day you upload, earlier shows nobody has booked are replaced, so you can upload a corrected week.
      </p>
      {state?.errors && (
        <ul className="space-y-1 rounded-lg bg-bad/10 px-3 py-2 text-sm text-bad" role="alert">
          {state.errors.map((e) => <li key={e}>{e}</li>)}
        </ul>
      )}
      {state?.ok && <p className="rounded-lg bg-ok/10 px-3 py-2 text-sm text-ok" role="status">{state.ok}</p>}
      <button className="btn-primary w-full py-3" disabled={pending}>{pending ? "Uploading…" : "Put shows on sale"}</button>
    </form>
  );
}
