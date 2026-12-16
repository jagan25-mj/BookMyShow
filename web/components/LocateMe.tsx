"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";

/**
 * Finds the visitor's nearest city from the browser's location and switches to it. The
 * position goes to this site only, to pick the city, and isn't stored.
 */
export function LocateMe({ className = "", label = "Use my location" }: { className?: string; label?: string }) {
  const path = usePathname();
  const [state, setState] = useState<"idle" | "busy" | "denied" | "unsupported">("idle");
  const locate = () => {
    if (!("geolocation" in navigator)) return setState("unsupported");
    setState("busy");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const q = new URLSearchParams({ lat: pos.coords.latitude.toFixed(3), lon: pos.coords.longitude.toFixed(3), back: path });
        window.location.href = `/city/near?${q}`;
      },
      () => setState("denied"),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 600_000 },
    );
  };
  return (
    <span className={className}>
      <button type="button" onClick={locate} disabled={state === "busy"} className="inline-flex items-center gap-1.5 font-semibold disabled:opacity-60" data-testid="locate-me">
        <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /><circle cx="12" cy="12" r="8" /></svg>
        {state === "busy" ? "Finding you…" : label}
      </button>
      {state === "denied" && <span className="ml-2 text-xs opacity-70">Location is off. Pick a city instead.</span>}
      {state === "unsupported" && <span className="ml-2 text-xs opacity-70">This browser can't share a location.</span>}
    </span>
  );
}
