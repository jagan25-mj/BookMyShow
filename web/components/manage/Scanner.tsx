"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { checkInTicket, type CheckInResult } from "@/app/actions/manage";

type Detector = { detect(src: CanvasImageSource): Promise<Array<{ rawValue: string }>> };
declare global {
  interface Window {
    BarcodeDetector?: new (o: { formats: string[] }) => Detector;
  }
}

const TEXT: Record<string, [string, string]> = {
  ok: ["Valid: let them in", "bg-ok text-white"],
  already_used: ["Already used", "bg-bad text-white"],
  void: ["Cancelled ticket", "bg-bad text-white"],
  not_found: ["Not a ticket for your events", "bg-bad text-white"],
};

export function Scanner() {
  const video = useRef<HTMLVideoElement>(null);
  const [camera, setCamera] = useState<"off" | "on" | "unsupported" | "denied">("off");
  const [code, setCode] = useState("");
  const [result, setResult] = useState<CheckInResult | null>(null);
  const [pending, start] = useTransition();
  const busy = useRef(false);
  const lastCode = useRef("");

  const check = (raw: string) =>
    start(async () => {
      busy.current = true;
      setResult(await checkInTicket(raw));
      busy.current = false;
    });

  useEffect(() => {
    if (camera !== "on") return;
    let stream: MediaStream | null = null;
    let timer = 0;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (!video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        const detector = new window.BarcodeDetector!({ formats: ["qr_code"] });
        timer = window.setInterval(async () => {
          if (busy.current || !video.current) return;
          const [hit] = await detector.detect(video.current).catch(() => []);
          if (hit && hit.rawValue !== lastCode.current) {
            lastCode.current = hit.rawValue;
            check(hit.rawValue);
          }
        }, 400);
      } catch {
        setCamera("denied");
      }
    })();
    return () => {
      clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera]);

  const shown = result && ("error" in result ? ([result.error, "bg-bad text-white"] as const) : TEXT[result.result]);
  return (
    <div className="mt-8 space-y-5">
      <div className="overflow-hidden rounded-2xl border border-line bg-ink">
        {camera === "on" ? (
          <video ref={video} className="aspect-video w-full object-cover" muted playsInline />
        ) : (
          <div className="grid aspect-video place-items-center p-6 text-center text-sm text-white/80">
            {camera === "unsupported" ? "This browser can’t read QR codes from the camera. Type the code below instead." : camera === "denied" ? "Camera access was refused. Type the code below instead." : (
              <button className="btn bg-white text-ink" onClick={() => setCamera(window.BarcodeDetector ? "on" : "unsupported")}>Start camera</button>
            )}
          </div>
        )}
      </div>
      <form className="flex gap-2" onSubmit={(e) => (e.preventDefault(), check(code))}>
        <label htmlFor="code" className="sr-only">Ticket code</label>
        <input id="code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Ticket code (32 characters)" className="field font-mono text-sm" autoComplete="off" />
        <button className="btn-primary" disabled={pending || !code.trim()}>Check</button>
      </form>
      {shown && result && (
        <div className={`rounded-2xl px-5 py-4 ${shown[1]}`} role="status" data-testid="check-in-result">
          <p className="font-display text-2xl font-bold">{shown[0]}</p>
          {"title" in result && result.title && <p className="text-sm opacity-90">{result.title} · {result.seat}</p>}
          {"at" in result && result.at && result.result === "already_used" && <p className="text-sm opacity-90">First scanned {new Date(result.at).toLocaleTimeString("en-IN")}</p>}
        </div>
      )}
    </div>
  );
}
