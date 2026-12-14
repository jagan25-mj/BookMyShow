"use client";

import { useActionState, useState, useTransition } from "react";
import { adminCancel, createPromo, retryRefund, rollForwardUnsold, setPromoActive, setRole } from "@/app/actions/manage";

type Role = "customer" | "organizer" | "admin";

export function RoleEditor({ userId, role, orgs, self }: { userId: string; role: Role; orgs: Array<{ id: string; name: string }>; self: boolean }) {
  const [value, setValue] = useState<Role>(role);
  const [org, setOrg] = useState(orgs[0]?.id ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <span className="flex flex-wrap items-center gap-2">
      <select aria-label="Role" value={value} disabled={self} onChange={(e) => setValue(e.target.value as Role)} className="rounded-lg border border-line px-2 py-1">
        <option value="customer">Customer</option><option value="organizer">Organizer</option><option value="admin">Admin</option>
      </select>
      {value === "organizer" && (
        <select aria-label="Organizer" value={org} onChange={(e) => setOrg(e.target.value)} className="rounded-lg border border-line px-2 py-1">
          {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
      )}
      {!self && (
        <button className="text-xs font-semibold text-brand underline" disabled={pending}
          onClick={() => start(async () => { const r = await setRole(userId, value, value === "organizer" ? org : null); setMsg(r.error ?? "Saved"); })}>
          Save
        </button>
      )}
      {msg && <span className="text-xs text-muted" role="status">{msg}</span>}
    </span>
  );
}

export function AdminBookingCancel({ bookingRef }: { bookingRef: string }) {
  const [sure, setSure] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (msg) return <span className="text-xs text-muted">{msg}</span>;
  return sure ? (
    <span className="flex gap-2 text-xs">
      <button className="font-semibold text-bad underline" disabled={pending} onClick={() => start(async () => setMsg((await adminCancel(bookingRef)).error ?? "Cancelled"))}>Confirm cancel</button>
      <button className="underline" onClick={() => setSure(false)}>Keep</button>
    </span>
  ) : (
    <button className="text-xs text-bad underline" onClick={() => setSure(true)}>Cancel</button>
  );
}

export function RefundRetry({ bookingRef }: { bookingRef: string }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (msg) return <span className="block text-xs text-muted">{msg}</span>;
  return (
    <button className="mt-1 block text-xs font-semibold text-bad underline" disabled={pending}
      onClick={() => start(async () => setMsg((await retryRefund(bookingRef)).error ?? "Refunded"))}>
      {pending ? "Refunding…" : "Refund stuck: retry"}
    </button>
  );
}

export function PromoToggle({ code, active }: { code: string; active: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button className={`text-xs underline ${active ? "text-bad" : "text-brand"}`} disabled={pending} onClick={() => start(() => setPromoActive(code, !active))}>
      {active ? "Switch off" : "Switch on"}
    </button>
  );
}

export function PromoForm() {
  const [state, action, pending] = useActionState(createPromo, undefined);
  const [kind, setKind] = useState("percent");
  return (
    <form action={action} className="space-y-3 rounded-2xl border border-line bg-card p-5 text-sm">
      <p className="font-semibold">New offer code</p>
      <label className="block">Code<input name="code" required placeholder="DIWALI20" className="field mt-1 py-2 uppercase" /></label>
      <label className="block">Shown to customers as<input name="title" required placeholder="20% off, up to ₹200" className="field mt-1 py-2" /></label>
      <div className="flex gap-2">
        <label className="block flex-1">Type
          <select name="kind" value={kind} onChange={(e) => setKind(e.target.value)} className="field mt-1 py-2"><option value="percent">Percent off</option><option value="flat">Rupees off</option></select>
        </label>
        <label className="block flex-1">{kind === "percent" ? "Percent" : "Rupees"}<input name="amount" type="number" min="1" step={kind === "percent" ? 1 : 0.01} required className="field mt-1 py-2" /></label>
      </div>
      <div className="flex gap-2">
        {kind === "percent" && <label className="block flex-1">Max off (₹)<input name="maxOff" type="number" min="0" step="0.01" className="field mt-1 py-2" /></label>}
        <label className="block flex-1">Min order (₹)<input name="minOrder" type="number" min="0" step="0.01" defaultValue="0" className="field mt-1 py-2" /></label>
      </div>
      <label className="block">Runs for (days)<input name="days" type="number" min="1" max="365" defaultValue="30" required className="field mt-1 py-2" /></label>
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Saving…" : "Create code"}</button>
      {state?.error && <p className="text-bad" role="alert">{state.error}</p>}
      {state?.ok && <p className="text-ok" role="status">{state.ok}</p>}
    </form>
  );
}

export function RollForward({ past }: { past: number }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-card px-5 py-4 text-sm">
      <p className="flex-1">{past ? `${past} unsold event${past > 1 ? "s and shows have" : " or show has"} already passed.` : "No unsold events in the past."} Moving them forward a week at a time keeps the listings full while you set up real ones.</p>
      {msg ? <span className="text-muted" role="status">{msg}</span> : (
        <button className="btn-ghost" disabled={pending || !past} onClick={() => start(async () => setMsg(`Moved ${(await rollForwardUnsold()).moved}.`))}>{pending ? "Moving…" : "Move them forward"}</button>
      )}
    </div>
  );
}
