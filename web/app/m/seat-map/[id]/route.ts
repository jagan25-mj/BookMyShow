import { eventById, seatMap } from "@/lib/queries";
import { isUuid } from "@/lib/api";

/**
 * The 3D seat map as a bare page for the mobile app's web view. The page draws seats and
 * reports taps; the app owns the selection and the booking, and drives the page with
 * window.gs.setSeats(held, booked, blocked) / setSelected / viewSeat / overview / setClickMode.
 *
 * Messages to the app (window.ReactNativeWebView.postMessage, JSON):
 *   { type: "ready", totalSeats }            the venue has loaded
 *   { type: "tap", index, info }             a seat was chosen (info: block, row, seat…)
 *   { type: "info", seats: [info…] }         answer to window.gs.describe([index…])
 *   { type: "error", message }               the 3D view could not start
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = isUuid(id) ? await eventById(id.toLowerCase()) : null;
  const map = event ? await seatMap(event.id) : null;
  if (!event || !map) return new Response("Not found", { status: 404, headers: { "content-type": "text/plain" } });
  const isMovie = !!event.movie_id;
  const config = {
    stadiumUrl: `/engine/data/venues/${map.engine_venue}/stadium.json`,
    categories: event.prices.map((p) => ({ id: p.price_category, label: p.label, price: p.price_paise / 100 })),
    sectionCategory: map.section_category,
    maxSelect: event.max_per_order,
    seatCount: map.seat_count,
    venueName: isMovie ? `${event.venue_name} · ${event.stadium_name}` : event.venue_name,
  };
  // JSON inside a <script> tag: escape "<" so no value can close the tag.
  const json = JSON.stringify(config).replace(/</g, "\\u003c");
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="robots" content="noindex">
<title>Seat map</title>
<link rel="stylesheet" href="/engine/viewer.css">
<style>
  html, body { margin: 0; height: 100%; background: #0f1220; color: #fff; overflow: hidden; -webkit-user-select: none; user-select: none; font-family: system-ui, sans-serif; }
  #host { position: fixed; inset: 0; }
  #msg { position: fixed; inset: 0; display: grid; place-items: center; padding: 24px; text-align: center; font-size: 14px; color: rgba(255,255,255,.75); }
</style>
</head>
<body>
<div id="host"></div>
<div id="msg" role="status">Loading the 3D ${isMovie ? "hall" : "venue"}…</div>
<script type="module">
const cfg = ${json};
const post = (m) => { try { (window.ReactNativeWebView || window.parent).postMessage(JSON.stringify(m), "*"); } catch (e) {} };
const msg = document.getElementById("msg");
let viewer = null;
let queued = { status: null, selected: [] };
window.gs = {
  // Sparse lists of seat indexes, so a big venue doesn't need a 40,000-entry message every poll.
  setSeats(held, booked, blocked) {
    const s = new Uint8Array(cfg.seatCount);
    const put = (list, code) => { for (const i of list || []) if (i >= 0 && i < s.length) s[i] = code; };
    put(held, 1); put(booked, 2); put(blocked, 3);
    queued.status = s; viewer && viewer.setStatus(s);
  },
  setSelected(arr) { queued.selected = arr; viewer && viewer.setSelected(arr); },
  viewSeat(i) { viewer && viewer.viewSeat(i); },
  overview() { viewer && viewer.overview(); },
  describe(arr) { viewer && post({ type: "info", seats: arr.map((i) => viewer.seatInfo(i)).filter(Boolean) }); },
};
try {
  const mod = await import("/engine/viewer.js");
  viewer = await mod.createStadiumViewer(document.getElementById("host"), {
    stadiumUrl: cfg.stadiumUrl,
    categories: cfg.categories,
    sectionCategory: cfg.sectionCategory,
    vipCategory: "A",
    status: queued.status && queued.status.length === cfg.seatCount ? queued.status : new Uint8Array(cfg.seatCount),
    selected: queued.selected,
    maxSelect: cfg.maxSelect,
    venueName: cfg.venueName,
    onSeatClick: (index) => post({ type: "tap", index, info: viewer ? viewer.seatInfo(index) : null }),
  });
  if (queued.status && queued.status.length === cfg.seatCount) viewer.setStatus(queued.status);
  msg.remove();
  post({ type: "ready", totalSeats: viewer.totalSeats });
} catch (e) {
  msg.textContent = "The 3D seat map could not start on this phone.";
  post({ type: "error", message: String(e && e.message || e) });
}
</script>
</body>
</html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=600" } });
}
