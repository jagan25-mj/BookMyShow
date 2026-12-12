"use client";

import { useState, useTransition } from "react";
import { adminCancel, setRole } from "@/app/actions/manage";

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
