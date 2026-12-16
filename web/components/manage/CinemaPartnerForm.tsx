"use client";

import { useActionState } from "react";
import { setCinemaPartner, type LayoutState } from "@/app/actions/cinemas";

/** Admin: link a cinema to the organizer that runs it on Grandstand (its shows and halls). */
export function CinemaPartnerForm({ orgs }: { orgs: Array<{ id: string; name: string }> }) {
  const [state, action, pending] = useActionState<LayoutState, FormData>(setCinemaPartner, undefined);
  return (
    <form action={action} className="mt-4 grid gap-3 rounded-2xl border border-line bg-card p-5 sm:grid-cols-[2fr_1fr_auto] sm:items-end" data-testid="cinema-partner">
      <label className="block">
        <span className="mb-1 block text-sm font-medium">Cinema</span>
        <input name="venue" required className="field" placeholder="Its page address, e.g. …/venues/pvr-forum-mall-bengaluru" />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-medium">Run by</span>
        <select name="organizerId" className="field">
          <option value="">Nobody (sample shows)</option>
          {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
      </label>
      <button className="btn-primary py-3" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
      {state?.error && <p className="rounded-lg bg-bad/10 px-3 py-2 text-sm text-bad sm:col-span-3" role="alert">{state.error}</p>}
      {state?.ok && <p className="rounded-lg bg-ok/10 px-3 py-2 text-sm text-ok sm:col-span-3" role="status">{state.ok}</p>}
    </form>
  );
}
