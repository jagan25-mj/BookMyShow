# Implementation roadmap

Companion to [PROJECT_ANALYSIS.md](PROJECT_ANALYSIS.md), [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) and [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md).

## How we work

- **One phase at a time.** Each phase ends with:
  - working, tested software
  - an updated feature matrix (`replica/features.csv`)
  - a short report: what was built, files changed, test results, open issues
- **Thin slice first.** Phases 1–5 build one complete path, from a real event to a 3D seat to a paid booking to a QR ticket. The admin and organizer apps come after that path works end to end.
- **Nothing breaks along the way.**
  - The existing 188 unit tests and the WebKit/Firefox smoke tests run in every phase.
  - The current viewer keeps deploying to Render until the new app replaces it.
- **No fake money.** Payments use Razorpay **test mode** until you explicitly switch to live keys.

## What I need from you, and when

| Before phase | Item | Why |
|---|---|---|
| 1 | A Supabase project (or a go-ahead to create one through the connected Supabase connector, after I show you the cost) | Database, auth, realtime |
| 2 | The final product name, or approval to keep "Grandstand" for now | Trademark (analysis section 1) |
| 2 | A Google Cloud OAuth client ID and secret (optional at first; email sign-in works without it) | Google sign-in |
| 5 | Razorpay **test** key id, key secret and webhook secret. You add them to Supabase secrets yourself; I never need to see them | Payments |
| 9 | Vercel access to the GitHub repo, or a decision to stay on Render | Hosting |
| Go-live | Razorpay live keys after KYC, a domain, refund and terms text reviewed by you | Production |

---

## Phase 0: Restructure the repo without changing behaviour (S)

**Build**
- Turn the repo into npm workspaces.
- Move today's `src/` engine into `packages/stadium-model` (pure TypeScript) and `packages/stadium-engine` (Three.js).
- Move the Vite app to `apps/viewer`, importing both packages.
- Add the `createStadiumViewer()` API (architecture section 4.2) as a facade over the existing code.

**Tests**
- All 188 unit tests pass.
- WebKit and Firefox smoke tests pass.
- The Render build command is updated, and the live site still loads all six venues.

**Done when** the viewer works exactly as before and the engine can be imported by another app.

---

## Phase 1: Database (M)

**Build**
- The `supabase/` folder, with the migrations from the schema document (section 8) in order.
- RLS, booking functions, cron, and the realtime trigger.
- `seed-stadiums.ts` loads the six existing venues with their real seat codes.
- `seed.sql` adds cities, categories, two organizers and about 20 fictional events with pricing, some of them on sale.

**Tests (pgTAP)**
- RLS matrix: each role, and every table in the schema document's table.
- `hold_seats`:
  - all-or-nothing behaviour
  - limit of 10 seats
  - one active hold per user
  - rate limit
  - **50 parallel sessions on one seat give exactly 1 winner**, run with `pgbench` scripts
- Expiry releases seats. A hold that has lapsed but not yet been expired by cron can be taken again.
- `confirm_booking`:
  - is idempotent
  - rejects an amount mismatch
  - handles the seat-conflict path
- The same seat is independent in two different events.

**Done when** `supabase db reset` builds everything from scratch and all database tests pass.

---

## Phase 2: Web app shell, design system and auth (M)

**Build**
- `apps/web` in Next.js 16.
- Design tokens for the dark cinematic theme, with `/replica-design` producing an original palette and a contrast check.
- Base components: button, input, chip, card, rail, modal, sheet, toast, skeleton, stepper, sticky action bar, empty and error states.
- Header with city picker and search, and a footer.
- Supabase Auth: email (magic link and password) and Google; profile created on sign-up.
- Role-aware middleware for `/admin` and `/organizer`.

**Tests**
- Playwright: register, log in, log out, redirect to sign-in from a protected page, and a customer refused from `/admin` both by the server and by RLS.
- Accessibility checks with axe on the shell.

---

## Phase 3: Discovery (M)

**Build**
- City selection, stored in a cookie and the profile.
- Home: featured hero event, then rails for trending, cricket, football, concerts, popular stadiums, recommended, and offers.
- Pages for movies, sports and stadium events.
- Listing pages with filters (category, date, price, language) and URL-driven state.
- Postgres full-text search with suggestions.
- Event detail: info card, show picker for listings, "view the stadium" teaser, share.
- Venue and stadium pages.
- ISR, metadata, JSON-LD `Event`, and per-page OG images.

**Tests**
- Playwright: event discovery, filters, search, event details.
- Lighthouse on home and an event page.
- Snapshot of JSON-LD validity.

---

## Phase 4: The 3D booking engine on live data (L), the core of the product

**Build**
- `<StadiumViewer>` client component on `/book/[eventId]`, lazy-loaded.
- Snapshot plus realtime delta pipeline (architecture section 5.3).
- Engine changes:
  - **availability colour mode** (green, blue, red, orange, gold), keeping the price mode as a toggle
  - **multi-select** up to the event's limit, refusing booked and locked seats
  - section hover card with name, category, price range, and free and taken counts
  - seat hover card with id, row, number, section, category, price and status
  - fly to the section on click
  - reset camera
- Floating booking panel: stadium, section, seats, prices for each seat, fees, GST, total. Built in Zustand and server-priced.
- **Reserve** calls `hold_seats`, then shows a countdown, then moves on to checkout. Losing a seat to someone else shows a clear message and refreshes the map.
- **2D seat map** fallback, and an automatic switch when WebGL is unavailable or weak.
- Keep the seat view, sightline notes, facilities and crowd (drawn from live bookings).

**Tests**
- Playwright:
  - stadium loads
  - camera orbit, zoom and reset
  - section selection, single seat, multiple seats
  - booked seat refused
  - reservation and countdown
- **Concurrency:** two browser contexts race for the same seat; one gets the hold, and the other sees it turn orange within 2 seconds.
- Mobile viewport; WebGL disabled shows the 2D map.
- Frame time and heap budgets on the 54,000-seat stadium.

---

## Phase 5: Checkout, payment and tickets (L)

**Build**
- Edge Functions: `payments-create-order`, `payments-verify`, `payments-webhook`, `tickets-sign`.
- Checkout page: order summary, promo code, Razorpay Checkout, and failure and retry states.
- Confirmation page with the booking reference and **QR tickets**.
- "My bookings" list and detail, with a receipt page and PDF.
- Webhook idempotency, and an automatic refund on a seat conflict.

**Tests**
- Deno tests for signature verification: valid, tampered, replayed.
- Playwright with Razorpay test mode: payment success leads to a confirmed booking and a QR code; payment failure keeps the hold and allows a retry; closing the tab after paying still confirms the booking through the webhook (simulated with a signed test webhook).
- A booking is never confirmed by the client callback alone. A test proves this by sending a fake success with a bad signature.

**Done when** a stranger can find an event, pick seats in 3D, pay with a Razorpay test card, and get a scannable QR ticket.

---

## Phase 6: Customer account features (M)

Profile and settings, notifications (realtime plus email), the offers page, promotions in checkout, help and support (FAQ plus a contact form that writes a ticket row), customer cancellation within policy, and event reminders sent by cron.

**Tests:** profile edit, notification arrives on booking, promo applied and limits enforced, cancellation leads to a refund in test mode.

---

## Phase 7: Organizer app (L)

1. Dashboard
2. Create event wizard: details, venue and stadium, schedule, pricing for each category, preview in 3D, publish
3. Manage venues
4. Configure seating: assign price categories to sections and block seats, in the 3D or 2D editor
5. Ticket pricing
6. Booking analytics
7. Revenue reports (CSV export)
8. **Check-in scanner**: camera QR, works offline with the public key, syncs scans

**Tests:** create and publish an event end to end; pricing changes show up in the customer map; RLS stops organizer A from touching organizer B's events; check-in accepts a ticket once and rejects it the second time.

---

## Phase 8: Admin app (L)

1. Dashboard
2. Event management (approve, feature, cancel with automatic refunds)
3. Stadium management (import a config, regenerate seats, upload a GLB shell)
4. Seating configuration
5. Booking management (search, resend, void)
6. Pricing management
7. User management (roles, through an audited function)
8. Refund management
9. Analytics (sales, conversion, hold-to-pay funnel)
10. Promotional campaigns

**Tests:** role changes are audited, a refund flows through Razorpay test mode, cancelling an event refunds every booking.

---

## Phase 9: Hardening and launch (M)

- The full **17-scenario Playwright suite** from the brief, on Chromium, WebKit and Firefox, desktop and mobile.
- Automated screenshot comparison against our own design specs.
- Checks for console errors, network and API failures, and database errors.
- Performance: frame time, memory, Lighthouse.
- `security-review` pass, CSP, rate-limit rules, dependency audit.
- Sitemap, robots, metadata review, structured data.
- Monitoring and alerts.
- Deploy the web app to Vercel (or Render) and Supabase production. Retire `apps/viewer` or keep it as a public demo.
- `/replica-diff` parity report against the feature matrix.

---

## Size and order

| Phase | Size | Depends on |
|---|---|---|
| 0 Restructure | S | – |
| 1 Database | M | 0, Supabase project |
| 2 Shell and auth | M | 1 |
| 3 Discovery | M | 2 |
| 4 3D booking on live data | L | 1, 2 (can start in parallel with 3) |
| 5 Payments and tickets | L | 4, Razorpay test keys |
| 6 Account features | M | 5 |
| 7 Organizer | L | 5 |
| 8 Admin | L | 5 |
| 9 Hardening and launch | M | all |

S is about a few days, M is 1–2 weeks and L is 2–4 weeks of focused work. Phases 6, 7 and 8 can run in parallel once phase 5 is done.
