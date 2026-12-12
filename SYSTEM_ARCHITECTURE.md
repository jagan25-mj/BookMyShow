# System architecture

Working product name: **Grandstand**. The brand is not final; see PROJECT_ANALYSIS.md section 1.
Companion documents: [PROJECT_ANALYSIS.md](PROJECT_ANALYSIS.md), [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md), [IMPLEMENTATION_ROADMAP.md](IMPLEMENTATION_ROADMAP.md).

---

## 1. Principles

1. **The server decides availability and money.** The browser shows state and asks for changes. Postgres functions decide them, in one transaction each. A booking is paid only after the server has verified a Razorpay signature or webhook.
2. **Keep the 3D engine.** The existing engine is moved, not rewritten (ADR-1).
3. **Each layer does one job.**
   - Browser: rendering and input.
   - Next.js server: pages, SEO and session-aware reads.
   - Supabase Edge Functions: anything that holds a secret (Razorpay, QR signing).
   - Postgres: rules, invariants and permissions (RLS).
4. **Every phase ships something that works and is tested.** No mock screens.

---

## 2. System context

```
                 ┌──────────────────────────── Browser ─────────────────────────────┐
                 │ Next.js pages (React)            Stadium engine (Three.js, WebGL) │
                 │ discovery, checkout, admin,      3D bowl, sections, seats,        │
                 │ organizer                        seat view; 2D fallback map       │
                 └───────┬───────────────────────────────┬──────────────────────────┘
                         │ HTTPS (SSR, RSC, actions)      │ supabase-js: RPC + Realtime (WSS)
                 ┌───────▼────────┐              ┌────────▼───────────────────────────┐
                 │ Next.js on     │  service     │ Supabase                           │
                 │ Vercel         ├─────────────►│  Auth (email, Google)              │
                 │ (SSR/ISR, OG,  │  reads only  │  Postgres + RLS + SQL functions    │
                 │ sitemap)       │              │  Realtime (Broadcast from DB)      │
                 └────────────────┘              │  Storage (images, GLB, receipts)   │
                                                 │  Edge Functions (Deno):            │
                                                 │   payments-create-order            │
                                                 │   payments-verify                  │
                                                 │   payments-webhook  ◄──────────────┼── Razorpay webhooks
                                                 │   refunds, tickets-sign, check-in  │
                                                 │  pg_cron (expire holds, reminders) │
                                                 └───────┬────────────────────────────┘
                                                         │ HTTPS (key id + secret)
                                                 ┌───────▼────────┐
                                                 │ Razorpay       │  Orders, Checkout,
                                                 │ (test → live)  │  Payments, Refunds
                                                 └────────────────┘
```

---

## 3. Repository layout

The repo becomes an npm-workspaces monorepo. The current Vite app keeps running throughout the migration, so the Render deployment never breaks.

```
/
├─ apps/
│  ├─ web/                    Next.js 16 (App Router, TypeScript)
│  │  ├─ app/(customer)/      home, discover, movies, sports, events/[slug], book/[showId],
│  │  │                       checkout, bookings, profile, notifications, offers, help
│  │  ├─ app/admin/           dashboard, events, stadiums, seating, bookings, pricing,
│  │  │                       users, refunds, analytics, campaigns
│  │  ├─ app/organizer/       dashboard, events/new, venues, seating, pricing, analytics,
│  │  │                       revenue, check-in
│  │  ├─ app/api/             health, OG images; no secrets here
│  │  ├─ components/          design system (ui/), booking/, stadium/ (engine adapter)
│  │  └─ lib/                 supabase clients (server, browser), queries, zod schemas
│  └─ viewer/                 today's Vite app, moved here. Kept as a standalone demo
├─ packages/
│  ├─ stadium-model/          pure TS, no three: config types, generateStadium, bowlPath,
│  │                          viewNotes, facilities, seat-id codec
│  ├─ stadium-engine/         three.js: scene, camera, interaction, quality, seat colouring;
│  │                          exports createStadiumViewer()
│  └─ shared/                 domain types generated from the DB, money and fee maths
├─ supabase/
│  ├─ migrations/             timestamped SQL (schema, RLS, functions, triggers, cron)
│  ├─ functions/              Edge Functions (Deno)
│  ├─ seed/                   seed.sql + seed-stadiums.ts (runs stadium-model, inserts seats)
│  └─ tests/                  pgTAP tests for RLS and the booking functions
├─ e2e/                       Playwright (existing smoke + platform suites)
└─ docs/
```

Why one Next.js app for customer, admin and organizer: they share auth, the design system and data access. Role checks happen in RLS and in middleware. Each area can be split into its own app later if traffic or team size calls for it.

---

## 4. Frontend

### 4.1 Web app (Next.js 16, App Router)

| Concern | Choice |
|---|---|
| Rendering | Server Components by default. Home, listings and event pages use ISR (revalidated every 60 s, plus revalidate-on-publish), so they are fast, cacheable and crawlable. Booking, checkout and account pages are dynamic and need a session |
| Data | `@supabase/ssr` server client in Server Components and Server Actions (user session, RLS applies). Browser client only for realtime and booking RPCs |
| Client state | Zustand for booking state (selection, hold, countdown), as the brief asks. It bridges to the engine's store |
| Forms and validation | zod schemas shared by client and server |
| Styling | CSS variables for design tokens plus CSS Modules (no runtime CSS-in-JS). Dark theme first, with a light theme for admin tables |
| Images | `next/image` from Supabase Storage, AVIF/WebP, blur placeholders |
| Motion | CSS transitions and View Transitions for route changes. No animation library unless one is needed |
| SEO | `generateMetadata` per page, JSON-LD (`Event`, `Place`, `Offer`, `BreadcrumbList`), `app/sitemap.ts` built from published events, `app/robots.ts`, OG images |

### 4.2 Stadium engine: ADR-1

**Context.** The brief lists React Three Fiber and Drei. The existing engine is plain Three.js and is tested:
- 54,244 seats drawn with one `InstancedMesh` per section, with near/far LOD
- a sightline engine
- a camera guaranteed never to enter the building
- adaptive quality, holding 60 fps on integrated GPUs

**Decision.**
- Keep the engine in plain Three.js, as `packages/stadium-engine`, behind a small imperative API.
- Mount it from React with one client component, `<StadiumViewer>`.
- Use R3F and Drei for new 3D pieces where declarative code helps, such as the home page hero and stadium thumbnails. These are lazy-loaded and kept separate from the booking engine.

**Consequences.**
- No rewrite risk, and the hot path (instance colour updates for thousands of seats) stays free of React reconciliation.
- Two 3D styles in the codebase, accepted.
- The engine is loaded with `next/dynamic` and `ssr: false`, so it never touches server rendering.

Engine API, a sketch:

```ts
const viewer = createStadiumViewer(canvas, {
  stadium,                 // StadiumData from packages/stadium-model (or the DB)
  inventory,               // Uint8Array of status codes, indexed by seat index
  prices,                  // price per category for this event
  colourMode: 'availability' | 'price',
  quality: 'auto' | 'low' | 'high',
  maxSelectable: 10,
});
viewer.on('sectionHover', (s) => …);      // name, category, price range, free/taken counts
viewer.on('seatHover',   (seat) => …);    // id, row, number, section, category, price, status
viewer.on('selectionChange', (ids) => …); // multi-select, booked seats refused
viewer.applyInventoryDelta(changes);      // from realtime; repaints only affected sections
viewer.flyToSection(id); viewer.flyToSeat(id); viewer.resetCamera();
viewer.dispose();
```

### 4.3 Seat states and colours

| State | Source | Colour |
|---|---|---|
| Available | server `available` | Green |
| Selected | client only | Blue, with an outline |
| Booked | server `booked` | Red, greyed in the crowd view |
| Locked | server `held` by someone else, or `blocked` | Orange |
| VIP | section category `vip` or `box`, when available | Gold |

Red and green look alike to many colour-blind users. The legend therefore also uses shape (filled, ringed, crossed), the hover card always states the status in words, and a colour-blind palette is offered in settings. The existing price-colour mode stays as a toggle, since people pick seats by price too.

### 4.4 3D assets (GLTF/GLB)

- Seats, stands and the bowl stay **procedural**, from each stadium's config: exact, light and data-driven.
- Each stadium can also have an optional **GLB "shell"** modelled in Blender: façade, roof trusses, floodlight masts, screens, surroundings.
  - Pipeline: Blender export, then `gltf-transform` (meshopt compression, KTX2/Basis textures, prune, dedupe).
  - The file goes to Supabase Storage under `stadium-assets/{stadium_id}/{version}/shell.glb`.
  - The engine lazy-loads it after the first frame, using `GLTFLoader` with `MeshoptDecoder` and `KTX2Loader`.
  - Alignment rule: origin at the centre spot, +Y up, metres, +Z towards the main stand.
  - Budget: 3 MB on desktop, 1.5 MB on mobile.
- Generated `stadium.json` geometry is cached in Storage per stadium version with long cache headers.

### 4.5 Performance and mobile

- Already in place: instancing, per-section culling, near/far LOD, adaptive resolution, quality tiers.
- New:
  - inventory arrives as a compact byte array (1 byte per seat, about 54 KB raw, about 8 KB gzipped)
  - realtime deltas repaint only the affected section's instance colours
  - the engine chunk loads on the booking route only
- **2D fallback** (`<SeatMap2D>`): an SVG or canvas plan of the bowl, then a grid per section, drawn from the same section and seat data. It is used:
  - when WebGL is missing or `failIfMajorPerformanceCaveat` fails
  - when the device reports low memory (`navigator.deviceMemory <= 2`)
  - when the user picks "2D map"
  - as the accessible alternative for screen readers

---

## 5. Backend (Supabase)

### 5.1 Auth and roles

- Supabase Auth with email (magic link and password) and Google OAuth.
- A `profiles` row is created by a trigger on `auth.users` insert, with `role` defaulting to `customer`.
- Roles: `customer`, `organizer`, `admin`. Only admins can change roles, through a SECURITY DEFINER function.
- A Custom Access Token hook adds `user_role` to the JWT, so RLS can check it cheaply. RLS still verifies against `profiles` for writes that matter.
- Organizer access is scoped by `organizer_members (organizer_id, user_id)`: an organizer edits only their own events.

### 5.2 Seat holds and bookings (the critical path)

All steps below are Postgres functions (`SECURITY DEFINER`, `search_path` pinned) called through RPC. Full SQL is in DATABASE_SCHEMA.md section 5.

```
hold_seats(event_id, seat_ids[])            ← client (signed in)
  • at most 10 seats, at most one active hold per user per event (replaces the old one)
  • UPDATE event_seat_inventory SET status='held', hold_id=…, held_until=now()+10 min
      WHERE event_id=$1 AND seat_id = ANY($2)
        AND (status='available' OR (status='held' AND held_until < now()))
  • if rows updated ≠ seats asked for → raise SEAT_UNAVAILABLE (whole transaction rolls back)
  • returns hold id, expires_at and a server-computed price breakdown

release_hold(hold_id)                       ← client "change seats" / timer end
expire_holds()                              ← pg_cron every minute (correctness never depends on it:
                                              hold_seats treats expired holds as free)
```

Two people can never both get the same seat, because the conditional `UPDATE` takes a row lock and re-checks the status. The second transaction sees `held` and updates zero rows for that seat. No advisory locks or application-side checks are needed.

### 5.3 Live availability

- A trigger on `event_seat_inventory` changes calls `realtime.broadcast_changes` (Broadcast from Database) on the private topic `event:{event_id}:seats`, with a compact payload `{seat_index, status}`. Statement-level batching sends one message for a whole hold.
- The client does the following, in order:
  1. Subscribe to the topic.
  2. Fetch a snapshot with `get_seat_snapshot(event_id)` (byte array plus `version`).
  3. Apply deltas with a higher version.
  4. On reconnect, fetch the snapshot again.
- Section counters (free and taken) are read from `section_availability`, a view over the inventory with an index on `(event_id, section_id, status)`. The engine can also derive them from the snapshot.
- Why Broadcast and not `postgres_changes`: postgres_changes checks RLS for each subscriber on each change, which does not scale to thousands of viewers at on-sale time. Broadcast is authorised once, when the channel is joined.

### 5.4 Payments (Razorpay)

```
Client                     Edge Function                  Postgres                     Razorpay
  │ Pay (hold_id) ───────► payments-create-order
  │                         • auth user = hold owner, hold not expired
  │                         • amount = price_hold(hold_id) (server prices, fees, GST, promo)
  │                         • INSERT bookings(status 'pending_payment'), payments('created')
  │                         • POST /v1/orders {amount paise, currency INR, receipt booking_id} ──►
  │ ◄── {razorpay_order_id, key_id, amount}
  │ Razorpay Checkout (their hosted UI; card or UPI details never touch our servers)
  │ success handler ─────► payments-verify {order_id, payment_id, signature}
  │                         • HMAC_SHA256(order_id|payment_id, key_secret) == signature (constant-time compare)
  │                         • GET /v1/payments/{id}: status captured, amount and order match
  │                         • confirm_booking(booking_id, payment_id) ── one transaction:
  │                             held → booked for exactly the hold's seats, booking 'confirmed',
  │                             tickets created, hold closed, notification queued
  │ ◄── {booking ref}                                       ▲
  │                       payments-webhook ─────────────────┘  (payment.captured / payment.failed /
  │                         • verify X-Razorpay-Signature        refund.processed; idempotent on
  │                           with the webhook secret            event id)
```

- **Never from the frontend.** The success handler only asks the server to verify. If the user closes the tab, the webhook confirms the booking anyway.
- **Idempotency.** `payments.razorpay_payment_id` is unique, `webhook_events.id` is unique, and `confirm_booking` returns the existing result if it has already run.
- **Hold expired during payment.** If the seats are still free, confirm. If someone else took them, mark the booking `failed_seat_conflict` and issue an automatic full refund. Payment capture is automatic (set in the Razorpay order).
- **Failure.** `payment.failed` marks the attempt failed, and the hold remains until it expires so the user can retry.
- **Refunds.** An admin, or a policy (event cancelled), calls the `refunds` Edge Function, which calls the Razorpay refund API. `refund.processed` from the webhook marks the refund done, sets the booking to `refunded`, returns the seats to `available` if the event has not started, and voids the tickets.
- **Secrets.** `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` live only in Supabase function secrets. Test keys are used until go-live.

### 5.5 Tickets and check-in

- One ticket per booked seat (or per general-admission unit), with a random `ticket_code`.
- The QR code encodes `https://<domain>/t/<token>`, where the token is `ticket_id.exp.Ed25519-signature`, signed by the `tickets-sign` function with a key held in secrets. It works offline for scanners that have the public key.
- Check-in (organizer app, camera scanner):
  1. The `check-in` function verifies the signature.
  2. It runs `UPDATE tickets SET checked_in_at = now() WHERE id = $1 AND checked_in_at IS NULL AND status = 'valid'`, so a second scan finds nothing to update.
  3. It returns valid, already used or void.
- Receipts are an HTML receipt page plus a PDF made on demand, stored in Storage under `receipts/{user_id}/{booking_id}.pdf`. That folder is private; signed URLs are used to fetch it.

### 5.6 Notifications

`notifications` rows are written by the booking functions (confirmed, refund done, event changed, reminder 24 h before, queued by pg_cron). They appear in-app over Realtime on the topic `user:{id}`. Email is sent with Supabase Auth's SMTP for auth mail and an email provider for transactional mail, added in phase 6.

---

## 6. Security

| Area | Measure |
|---|---|
| Data access | RLS on every table; deny by default. Public read only for published events, venues, stadium geometry and anonymous availability. Write paths only through SECURITY DEFINER functions with checks inside |
| Secrets | Only in Supabase secrets and Vercel env. The service-role key is never sent to the browser. `NEXT_PUBLIC_*` holds only the anon key and the URL |
| Input | zod on every server action and Edge Function. Postgres CHECK constraints as the last line |
| Payments | HMAC verification on both the client callback and the webhook, constant-time compare, amount and order cross-check with the Razorpay API |
| Abuse | Per-user limits in SQL (one hold per event, at most 10 seats, at most 5 holds in 10 minutes). Vercel Firewall rate-limit rules on auth, hold and payment routes. Bot protection on sign-up |
| Web | Strict CSP (scripts from self and checkout.razorpay.com), HSTS, `frame-ancestors 'none'`, SameSite cookies |
| Audit | `audit_log` table written by admin-only functions (role change, refund, price change) |

---

## 7. Observability

- Structured JSON logs from Edge Functions and Next.js route handlers, with a request id carried end to end.
- Error tracking in the browser and on the server (Sentry, or Vercel's built-in monitoring if preferred).
- Business metrics: holds made and expired, payment success rate, time from seat to payment, realtime lag. Read from SQL views and shown on the admin dashboard.
- Alerts: webhook failures, refund errors, holds stuck past expiry, Realtime disconnect spikes.

---

## 8. Environments and deployment

| Env | Frontend | Backend | Payments |
|---|---|---|---|
| Local | `next dev` | `supabase start` (Docker) | Razorpay test keys |
| Preview | Vercel preview for each PR | Supabase branch, or a staging project | Test keys |
| Production | Vercel | Supabase production project | Live keys, after KYC and your go-ahead |

Migrations are applied by CI (`supabase db push`) before the web app deploys. Edge Functions are deployed with `supabase functions deploy`.

Vercel's GitHub app currently cannot see `jagan25-mj/3D_Booking_System`. Either grant it access, or run `apps/web` as a Render web service (Node). The architecture works on both.

---

## 9. Testing strategy

| Layer | Tool | Examples |
|---|---|---|
| Domain maths | Vitest | fees, GST, promo rules, seat id codec. The existing 188 engine tests keep running |
| Database | pgTAP | RLS for each role; `hold_seats` with 50 concurrent sessions on one seat gives exactly one winner; expiry; `confirm_booking` idempotency |
| Edge Functions | Deno test | signature check accepts a valid signature and rejects a tampered one; amount mismatch; webhook replay |
| End to end | Playwright | the 17 scenarios in the brief (roadmap phase 8), including two browser contexts racing for one seat, payment success and failure with Razorpay test cards, mobile viewports, a WebGL-off run that falls back to 2D |
| Visual | Playwright screenshots | against our own design specs, not against BookMyShow |
| Performance | Playwright + CDP | frame time during orbit, JS heap after 5 minutes of seat browsing, Lighthouse on discovery pages |
