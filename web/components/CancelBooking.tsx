"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cancelBooking } from "@/app/actions/booking";

export function CancelBooking({ bookingRef }: { bookingRef: string }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  if (!asking) return <button type="button" className="btn-ghost text-bad" onClick={() => setAsking(true)}>Cancel booking</button>;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-bad/40 bg-bad/5 px-4 py-3 text-sm" role="alertdialog" aria-label="Cancel this booking?">
      <span>Cancel every ticket in this booking? The seats go back on sale.</span>
      <button type="button" className="btn bg-bad px-4 py-1.5 text-white" disabled={pending}
        onClick={() => start(async () => {
          const r = await cancelBooking(bookingRef);
          if (r.error) setError(r.error);
          else router.refresh();
        })}>
        {pending ? "Cancelling…" : "Yes, cancel"}
      </button>
      <button type="button" className="underline" onClick={() => setAsking(false)}>Keep it</button>
      {error && <span className="w-full text-bad" role="alert">{error}</span>}
    </div>
  );
}
