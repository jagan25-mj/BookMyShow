"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { completePayment, confirmBooking, holdSeats, quoteHold, releaseHold, startPayment, type Quote } from "@/app/actions/booking";
import { rupees } from "@/lib/format";
import type { SeatState } from "@/lib/queries";
import type { SeatInfo, StadiumViewer, ViewerModule } from "@/lib/viewer-types";

interface Price {
  id: string;
  label: string;
  price: number;
  fee: number;
}

interface Props {
  eventId: string;
  stadiumUrl: string;
  seatCount: number;
  sectionCategory: string[];
  prices: Price[];
  maxSelect: number;
  initial: SeatState;
  onSale: boolean;
  isMovie: boolean;
  venueName: string;
  /** Online payment is on: confirming opens Razorpay Checkout. */
  payments: boolean;
}

interface RazorpayResponse { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }
interface RazorpayInstance { open(): void; on(event: string, cb: (r: { error?: { description?: string } }) => void): void }
declare global {
  interface Window { Razorpay?: new (opts: Record<string, unknown>) => RazorpayInstance }
}

/** Loads Razorpay Checkout once, on first use. */
function loadCheckout(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("checkout"));
    document.head.appendChild(s);
  });
}

const POLL_MS = 4000;
const SWATCHES = [
  ["#22a559", "Available"],
  ["#d4af37", "VIP / Recliner"],
  ["#2f6fed", "Selected"],
  ["#f08a24", "Held by someone"],
  ["#c2362f", "Booked"],
] as const;

function toStatus(n: number, s: SeatState): Uint8Array {
  const out = new Uint8Array(n);
  for (const i of s.held) out[i] = 1;
  for (const i of s.booked) out[i] = 2;
  for (const i of s.blocked) out[i] = 3;
  return out;
}

export function BookingClient(props: Props) {
  const { eventId, seatCount, sectionCategory, prices, maxSelect, onSale } = props;
  const host = useRef<HTMLDivElement>(null);
  const viewer = useRef<StadiumViewer | null>(null);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [state, setState] = useState<SeatState>(props.initial);
  const [selected, setSelected] = useState<number[]>(props.initial.mine?.seats ?? []);
  const [hold, setHold] = useState(props.initial.mine);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [promo, setPromo] = useState("");
  const [applied, setApplied] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [pending, start] = useTransition();
  const status = useMemo(() => toStatus(seatCount, state), [seatCount, state]);
  const priceOf = useMemo(() => new Map(prices.map((p) => [p.id, p])), [prices]);

  // Keep refs for the viewer's click callback, which is created once.
  const live = useRef({ selected, hold, status });
  live.current = { selected, hold, status };

  const onSeatClick = useCallback(
    (index: number) => {
      const cur = live.current;
      if (cur.hold) {
        setNotice("Your seats are held. Choose “Change seats” to pick different ones.");
        return;
      }
      if (cur.selected.includes(index)) {
        setSelected(cur.selected.filter((i) => i !== index));
      } else if (cur.selected.length >= maxSelect) {
        setNotice(`You can book up to ${maxSelect} seats at once.`);
      } else if (cur.status[index] !== 0) {
        setNotice("That seat isn't available.");
      } else {
        setSelected([...cur.selected, index]);
        setNotice(null);
      }
    },
    [maxSelect],
  );

  // Mount the 3D viewer once.
  useEffect(() => {
    let disposed = false;
    let v: StadiumViewer | null = null;
    (async () => {
      try {
        const mod = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ "/engine/viewer.js" as string)) as ViewerModule;
        if (disposed || !host.current) return;
        v = await mod.createStadiumViewer(host.current, {
          stadiumUrl: props.stadiumUrl,
          categories: prices.map((p) => ({ id: p.id, label: p.label, price: p.price / 100 })),
          sectionCategory,
          vipCategory: "A",
          status: live.current.status,
          selected: live.current.selected,
          maxSelect,
          venueName: props.venueName,
          onSeatClick: (i) => onSeatClick(i),
        });
        if (disposed) return v.destroy();
        viewer.current = v;
        setReady(true);
      } catch (err) {
        console.error(err);
        setLoadError(err instanceof Error ? err.message : "The 3D seat map could not start on this device.");
      }
    })();
    return () => {
      disposed = true;
      v?.destroy();
      viewer.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => viewer.current?.setStatus(status), [status, ready]);
  useEffect(() => viewer.current?.setSelected(selected), [selected, ready]);

  // Live seat statuses from the server. The answer is the same for everyone, so this page's
  // own held seats show up as "held" and are taken back out here.
  const refresh = useCallback(async () => {
    const res = await fetch(`/api/events/${eventId}/seats`, { cache: "no-store" });
    if (!res.ok) return;
    const pub = (await res.json()) as Omit<SeatState, "mine">;
    const own = new Set(live.current.hold?.seats ?? []);
    setState({ held: pub.held.filter((i) => !own.has(i)), booked: pub.booked, blocked: pub.blocked, mine: live.current.hold ?? null });
    // Seats someone else took while they were only selected here drop out of the selection.
    if (live.current.hold) return;
    const taken = new Set([...pub.held, ...pub.booked, ...pub.blocked]);
    setSelected((sel) => {
      const kept = sel.filter((i) => !taken.has(i));
      if (kept.length < sel.length) setNotice(`${sel.length - kept.length === 1 ? "A seat you picked was" : "Seats you picked were"} just taken by someone else.`);
      return kept;
    });
  }, [eventId]);
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && refresh(), POLL_MS);
    return () => clearInterval(t);
  }, [refresh]);

  // Hold countdown.
  useEffect(() => {
    if (!hold) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [hold]);
  const left = hold ? Math.max(0, Math.floor((new Date(hold.expiresAt).getTime() - now) / 1000)) : 0;
  useEffect(() => {
    if (hold && left === 0) {
      setHold(null);
      setQuote(null);
      setError("Your 10 minutes ran out and the seats were released.");
      void refresh();
    }
  }, [hold, left, refresh]);

  const holdId = hold?.holdId;
  useEffect(() => {
    setApplied(null);
    if (holdId) quoteHold(holdId, null).then(setQuote);
  }, [holdId]);

  const seats: Array<SeatInfo & { price?: Price }> = useMemo(() => {
    const v = viewer.current;
    if (!v) return [];
    return selected
      .map((i) => v.seatInfo(i))
      .filter((s): s is SeatInfo => !!s)
      .map((s) => ({ ...s, price: priceOf.get(sectionCategory[s.sectionIndex]) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, ready, priceOf, sectionCategory]);
  const subtotal = seats.reduce((n, s) => n + (s.price?.price ?? 0), 0);

  const doHold = () =>
    start(async () => {
      setError(null);
      const r = await holdSeats(eventId, selected);
      if (r.ok) {
        setHold({ holdId: r.holdId, seats: selected, expiresAt: r.expiresAt });
        setNotice(null);
      } else {
        setError(r.error);
        if (r.code === "AUTH_REQUIRED") location.assign(`/sign-in?next=/book/${eventId}`);
      }
      await refresh();
    });
  const doRelease = () =>
    start(async () => {
      if (hold) await releaseHold(hold.holdId);
      setHold(null);
      setQuote(null);
      await refresh();
    });
  const doPromo = () =>
    start(async () => {
      if (!hold) return;
      const code = promo.trim() || null;
      const q = await quoteHold(hold.holdId, code);
      setQuote(q);
      setApplied(q?.promoOk ? code : null);
      setError(q && !q.promoOk && code ? "That code isn't valid for this booking." : null);
    });
  const [paying, setPaying] = useState(false);
  const doPay = () =>
    start(async () => {
      if (!hold) return;
      setError(null);
      const p = await startPayment(hold.holdId, applied);
      if (!p.ok) {
        setError(p.error);
        await refresh();
        return;
      }
      setHold({ ...hold, expiresAt: p.expiresAt });
      try {
        await loadCheckout();
      } catch {
        setError("The payment window could not load. Check your connection and try again.");
        return;
      }
      setPaying(true);
      const rzp = new window.Razorpay!({
        key: p.keyId,
        order_id: p.orderId,
        amount: p.amount,
        currency: "INR",
        name: p.name,
        description: p.description,
        prefill: p.prefill,
        theme: { color: "#5b3df5" },
        modal: { ondismiss: () => setPaying(false), confirm_close: true },
        handler: (r: RazorpayResponse) =>
          start(async () => {
            const res = await completePayment(r.razorpay_order_id, r.razorpay_payment_id, r.razorpay_signature);
            setPaying(false);
            if (res && "error" in res) {
              setError(res.error);
              await refresh();
            }
          }),
      });
      rzp.on("payment.failed", (r) => setError(r.error?.description ? `Payment failed: ${r.error.description}` : "The payment didn't go through."));
      rzp.open();
    });
  const needsPayment = props.payments && (quote?.total ?? 0) >= 100;
  const doConfirm = () =>
    needsPayment ? doPay() : start(async () => {
      if (!hold) return;
      setError(null);
      const r = await confirmBooking(hold.holdId, applied);
      if (r && "error" in r) {
        setError(r.error);
        await refresh();
      }
    });

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <div className="relative h-[62vh] min-h-[420px] overflow-hidden rounded-2xl bg-ink lg:h-[calc(100dvh-170px)]">
        <div className="absolute inset-0">
          <div ref={host} className="h-full w-full" data-testid="seat-map" />
        </div>
        {!ready && !loadError && (
          <div className="absolute inset-0 grid place-items-center text-sm text-white/70" role="status">
            Loading the 3D {props.isMovie ? "hall" : "venue"}…
          </div>
        )}
        {loadError && (
          <div className="absolute inset-0 grid place-items-center p-8 text-center text-white" role="alert">
            <div>
              <p className="font-semibold">The 3D seat map could not load.</p>
              <p className="mt-2 text-sm text-white/70">{loadError}</p>
              <p className="mt-2 text-sm text-white/70">Try a recent version of Chrome, Edge, Firefox or Safari with hardware acceleration on.</p>
            </div>
          </div>
        )}
      </div>

      <aside className="flex flex-col gap-4" aria-label="Your booking">
        <div className="rounded-2xl border border-line bg-card p-5">
          <h2 className="font-display text-lg font-bold">Prices</h2>
          <ul className="mt-2 space-y-1.5 text-sm">
            {prices.map((p) => (
              <li key={p.id} className="flex justify-between">
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ background: p.id === "A" ? "#d4af37" : "#22a559" }} />
                  {p.label}
                </span>
                <span className="font-semibold">{rupees(p.price)}</span>
              </li>
            ))}
          </ul>
          <ul className="mt-4 flex flex-wrap gap-x-3 gap-y-1 border-t border-line pt-3 text-xs text-muted" aria-label="Seat colours">
            {SWATCHES.map(([c, l]) => (
              <li key={l} className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: c }} />
                {l}
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-line bg-card p-5" data-testid="selection">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-lg font-bold">{hold ? "Your held seats" : "Your seats"}</h2>
            <span className="text-sm text-muted">{selected.length}/{maxSelect}</span>
          </div>
          {!seats.length ? (
            <p className="mt-2 text-sm text-muted">
              Click a block of the {props.isMovie ? "hall" : "venue"} to zoom in, then click a seat to sit in it and see its view. Use “Select this seat” on its card, or switch the map to “Quick select” to pick several at once.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-line text-sm">
              {seats.map((s) => (
                <li key={s.index} className="flex items-center justify-between gap-2 py-2" data-testid="selected-seat">
                  <span>
                    <span className="font-semibold">{props.isMovie ? `Row ${s.row} · Seat ${s.seat}` : `Block ${s.section} · Row ${s.row} · Seat ${s.seat}`}</span>
                    <span className="block text-xs text-muted">{s.price?.label} · {s.price ? rupees(s.price.price) : ""}</span>
                  </span>
                  <span className="flex gap-1">
                    <button type="button" className="rounded-full border border-line px-2.5 py-1 text-xs hover:border-ink" onClick={() => viewer.current?.viewSeat(s.index)}>View</button>
                    {!hold && (
                      <button type="button" aria-label={`Remove row ${s.row} seat ${s.seat}`} className="rounded-full border border-line px-2.5 py-1 text-xs hover:border-bad hover:text-bad" onClick={() => setSelected(selected.filter((i) => i !== s.index))}>✕</button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {notice && <p className="mt-3 rounded-lg bg-flare/15 px-3 py-2 text-sm" role="status">{notice}</p>}
          {error && <p className="mt-3 rounded-lg bg-bad/10 px-3 py-2 text-sm text-bad" role="alert">{error}</p>}

          {!hold ? (
            <div className="mt-4">
              <div className="flex justify-between text-sm"><span>Tickets</span><span className="font-semibold">{rupees(subtotal)}</span></div>
              <button type="button" className="btn-primary mt-4 w-full py-3" disabled={!onSale || !selected.length || pending} onClick={doHold} data-testid="hold-seats">
                {pending ? "Holding…" : selected.length ? `Hold ${selected.length} seat${selected.length > 1 ? "s" : ""} for 10 minutes` : "Pick seats to continue"}
              </button>
              {!onSale && <p className="mt-2 text-xs text-muted">This show is not on sale.</p>}
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <p className="flex items-center justify-between rounded-lg bg-brand-soft px-3 py-2 text-sm" data-testid="hold-timer">
                <span>Held for you</span>
                <span className="font-mono text-base font-bold" aria-live="off">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>
              </p>
              <form className="flex gap-2" onSubmit={(e) => (e.preventDefault(), doPromo())}>
                <label className="sr-only" htmlFor="promo">Offer code</label>
                <input id="promo" value={promo} onChange={(e) => setPromo(e.target.value.toUpperCase())} placeholder="Offer code (try WELCOME10)" className="field py-2 text-sm" />
                <button className="btn-ghost px-4" disabled={pending}>Apply</button>
              </form>
              {quote && (
                <dl className="space-y-1 text-sm" data-testid="quote">
                  <div className="flex justify-between"><dt>Tickets</dt><dd>{rupees(quote.seats)}</dd></div>
                  <div className="flex justify-between text-muted"><dt>Convenience fee</dt><dd>{rupees(quote.fees)}</dd></div>
                  <div className="flex justify-between text-muted"><dt>GST on fee (18%)</dt><dd>{rupees(quote.tax)}</dd></div>
                  {quote.discount > 0 && <div className="flex justify-between text-ok"><dt>Offer {applied}</dt><dd>−{rupees(quote.discount)}</dd></div>}
                  <div className="flex justify-between border-t border-line pt-2 text-base font-bold"><dt>Total</dt><dd>{rupees(quote.total)}</dd></div>
                </dl>
              )}
              {!props.payments && <p className="text-xs text-muted">Online payment isn’t switched on yet: confirming books the seats without charging you.</p>}
              <button type="button" className="btn-primary w-full py-3" disabled={pending || paying || !quote} onClick={doConfirm} data-testid="confirm-booking">
                {paying ? "Waiting for payment…" : pending ? "Booking…" : needsPayment && quote ? `Pay ${rupees(quote.total)}` : "Confirm booking"}
              </button>
              {needsPayment && <p className="text-center text-xs text-muted">Secure payment by Razorpay: UPI, cards, netbanking and wallets.</p>}
              <button type="button" className="btn-ghost w-full" disabled={pending || paying} onClick={doRelease}>Change seats</button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
