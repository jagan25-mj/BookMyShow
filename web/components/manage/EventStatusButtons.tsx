"use client";

import { useState, useTransition } from "react";
import { setEventStatus } from "@/app/actions/manage";

const LABEL: Record<string, string> = { on_sale: "On sale", draft: "Draft", sold_out: "Sold out", cancelled: "Cancelled", completed: "Completed" };

export function EventStatusButtons({ id, status, sold = 0 }: { id: string; status: string; sold?: number }) {
  const [pending, start] = useTransition();
  const [sure, setSure] = useState(false);
  const go = (s: "on_sale" | "draft" | "cancelled") => start(() => setEventStatus(id, s));
  return (
    <span className="flex flex-wrap items-center gap-2">
      <span className={`chip ${status === "on_sale" ? "border-ok text-ok" : status === "cancelled" ? "border-bad text-bad" : ""}`}>{LABEL[status] ?? status}</span>
      {status === "draft" && <button className="text-xs font-semibold text-brand underline" disabled={pending} onClick={() => go("on_sale")}>Publish</button>}
      {status === "on_sale" && <button className="text-xs text-muted underline" disabled={pending} onClick={() => go("draft")}>Pause sales</button>}
      {status !== "cancelled" && status !== "completed" && (sure ? (
        <span className="flex flex-wrap items-center gap-2 text-xs">
          <span>{sold ? `Cancel and fully refund ${sold} ticket${sold > 1 ? "s" : ""}?` : "Cancel this event?"}</span>
          <button className="font-semibold text-bad underline" disabled={pending} onClick={() => go("cancelled")}>{pending ? "Cancelling…" : "Yes, cancel"}</button>
          <button className="underline" onClick={() => setSure(false)}>Keep</button>
        </span>
      ) : (
        <button className="text-xs text-bad underline" onClick={() => setSure(true)}>Cancel event</button>
      ))}
    </span>
  );
}
