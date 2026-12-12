"use client";

import { useTransition } from "react";
import { setEventStatus } from "@/app/actions/manage";

const LABEL: Record<string, string> = { on_sale: "On sale", draft: "Draft", sold_out: "Sold out", cancelled: "Cancelled", completed: "Completed" };

export function EventStatusButtons({ id, status }: { id: string; status: string }) {
  const [pending, start] = useTransition();
  const go = (s: "on_sale" | "draft") => start(() => setEventStatus(id, s));
  return (
    <span className="flex items-center gap-2">
      <span className={`chip ${status === "on_sale" ? "border-ok text-ok" : ""}`}>{LABEL[status] ?? status}</span>
      {status === "draft" && <button className="text-xs font-semibold text-brand underline" disabled={pending} onClick={() => go("on_sale")}>Publish</button>}
      {status === "on_sale" && <button className="text-xs text-muted underline" disabled={pending} onClick={() => go("draft")}>Pause sales</button>}
    </span>
  );
}
