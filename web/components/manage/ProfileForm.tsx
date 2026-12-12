"use client";

import { useActionState } from "react";
import { saveProfile, type FormState } from "@/app/actions/manage";

export function ProfileForm({ name, phone, city, cities }: { name: string; phone: string; city: string; cities: Array<{ slug: string; name: string }> }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveProfile, undefined);
  return (
    <form action={action} className="mt-6 space-y-4 rounded-2xl border border-line bg-card p-6">
      <label className="block"><span className="mb-1 block text-sm font-medium">Name</span><input name="name" defaultValue={name} className="field" required autoComplete="name" /></label>
      <label className="block"><span className="mb-1 block text-sm font-medium">Mobile number (optional)</span><input name="phone" defaultValue={phone} className="field" inputMode="tel" autoComplete="tel" /></label>
      <label className="block"><span className="mb-1 block text-sm font-medium">Home city</span>
        <select name="city" defaultValue={city} className="field"><option value="">Not set</option>{cities.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select>
      </label>
      {state?.error && <p className="text-sm text-bad" role="alert">{state.error}</p>}
      {state?.ok && <p className="text-sm text-ok" role="status">{state.ok}</p>}
      <button className="btn-primary" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
    </form>
  );
}
