"use client";

import { useActionState } from "react";
import { createEvent, type FormState } from "@/app/actions/manage";

export function NewEventForm({ orgs, stadiums }: { orgs: Array<{ id: string; name: string }>; stadiums: Array<{ id: string; name: string; sport: string; seat_count: number; venue: string; city: string }> }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createEvent, undefined);
  const L = ({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) => (
    <label className="block">
      <span className="mb-1 block text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
  return (
    <form action={action} className="mt-8 space-y-5 rounded-2xl border border-line bg-card p-6">
      <L label="Organizer">
        <select name="organizerId" className="field" required>{orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
      </L>
      <L label="Venue">
        <select name="stadiumId" className="field" required>
          {stadiums.map((s) => <option key={s.id} value={s.id}>{s.city}: {s.name} ({s.seat_count.toLocaleString("en-IN")} seats)</option>)}
        </select>
      </L>
      <L label="Category">
        <select name="category" className="field">
          <option value="cricket">Cricket</option><option value="football">Football</option><option value="basketball">Basketball</option>
          <option value="motorsport">Motorsport</option><option value="concerts">Concerts</option>
        </select>
      </L>
      <L label="Title"><input name="title" required maxLength={160} className="field" /></L>
      <L label="Tagline (optional)"><input name="tagline" maxLength={160} className="field" /></L>
      <L label="Description (optional)"><textarea name="description" rows={4} maxLength={4000} className="field" /></L>
      <div className="grid gap-4 sm:grid-cols-3">
        <L label="Starts (India time)"><input name="startsAt" type="datetime-local" required className="field" /></L>
        <L label="Duration (minutes)"><input name="duration" type="number" min={30} max={1440} defaultValue={180} className="field" /></L>
        <L label="Max tickets per booking"><input name="maxPerOrder" type="number" min={1} max={10} defaultValue={10} className="field" /></L>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Ticket prices (₹)</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[["A", "VIP", 4000], ["B", "Premium", 2500], ["C", "Standard", 1200], ["D", "Value", 600]].map(([c, label, v]) => (
            <L key={c} label={String(label)}><input name={`price${c}`} type="number" min={0} step={1} defaultValue={v} className="field" required /></L>
          ))}
        </div>
      </fieldset>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="publish" defaultChecked className="h-4 w-4" /> Put tickets on sale now</label>
      {state?.error && <p className="rounded-lg bg-bad/10 px-3 py-2 text-sm text-bad" role="alert">{state.error}</p>}
      <button className="btn-primary w-full py-3" disabled={pending}>{pending ? "Creating… (building the seat map and opening every seat for sale)" : "Create event"}</button>
    </form>
  );
}
