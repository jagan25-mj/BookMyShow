# Project analysis: 3D stadium ticketing platform

Status: analysis only. No platform code has been written yet. Read with [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md), [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) and [IMPLEMENTATION_ROADMAP.md](IMPLEMENTATION_ROADMAP.md).

Date: 2026-12-12.

---

## 1. What we are building, in one paragraph

An independently branded ticket marketplace for movies, sports, concerts and other live events, with the same core journeys as the big Indian ticketing sites:

1. Pick a city.
2. Discover events.
3. Open an event.
4. Pick a show.
5. Pick seats.
6. Pay.
7. Get a ticket.

It differs from them in one way: stadium events are booked inside a real-time 3D stadium. You orbit the bowl, open a section, pick seats in 3D, and see the view from your seat before you pay. The 3D engine already exists in this repo. The marketplace, accounts, real inventory, payments and admin tools do not.

### Naming

"BookMyShow" is a registered trademark of Bigtree Entertainment. A product called "BookMyShow 3D" would trade on their name and invite a takedown. This document uses the working name **Grandstand**, and the code will keep the name in a single config value, so it is a one-line change. Pick the final name, logo and palette with `/replica-brand` before launch.

---

## 2. The existing project

### 2.1 Stack

| | |
|---|---|
| Build | Vite 8, TypeScript 7 (`tsc --noEmit` in `npm run build`) |
| 3D | Three.js 0.187, used directly with no React and no R3F |
| UI | Plain DOM and one stylesheet (`src/ui/styles.css`, 1,400 lines) |
| State | A small store in `src/state/store.ts`, with `get`, `set` and `subscribe((s, prev) => …)` |
| Data | A Vite plugin (`plugins/stadiumDataPlugin.ts`) runs the procedural generator at build time. It writes `data/venues/<id>/stadium.json` and `tickets.json` for each venue, plus `data/venues.json` |
| Backend | None. Tickets, holds, orders and food orders are all in-browser and mock |
| Tests | Vitest: 9 files and 188 unit tests (generators, sightline clearance, openings, quality, tickets, VIP boxes, facilities, food). Playwright smoke tests (`e2e/smoke.e2e.ts`) on WebKit and Firefox, desktop and phone sizes |
| Deploy | Static site on Render (https://threed-booking-system.onrender.com), auto-deployed from `jagan25-mj/3D_Booking_System` `main`. `vercel.json` exists, but the Vercel GitHub app has no access to that repo |
| Size | About 13,000 lines including tests and CSS. About 9.3 MB of generated JSON for 6 venues |

### 2.2 What works today, which we keep

| Capability | Where | Notes for the platform |
|---|---|---|
| Procedural stadium generator: stands, tiers, rows, corners, roof, openings, VIP boxes | `src/data/generateStadium.ts`, `src/config/**` | Becomes the source of every stadium's sections and seats in the database (section 6.1) |
| Six venues: generic football bowl, four-stands, St James' Park (approximate), cricket ground, basketball arena, F1 grandstand | `src/config/` | Become seed stadiums |
| Sports surfaces for football, cricket, basketball and F1 | `src/scene/pitch.ts`, `src/scene/surfaces.ts` | Keep |
| Instanced seats: one `InstancedMesh` per section, per-section frustum culling, near/far chair LOD | `src/scene/seats.ts` | Already meets the "instanced meshes and LOD" requirement for 54,000 seats |
| Instanced crowd on sold seats, with LOD and density cut by draw count | `src/scene/crowd.ts` | Keep. Drive it from live inventory |
| Picking a section, then a seat; hover; keyboard navigation | `src/interaction/*` | Keep. Add multi-select |
| Camera: overview orbit, fly to a section, first-person seat view, intro fly-in, a guarantee that the camera never enters the building | `src/camera/cameraController.ts`, `src/scene/clearance.ts` | Keep. Covers orbit, zoom, pan, reset and smooth transitions |
| Sightline numbers for each seat (C-value clearance, distance to the pitch, roof cover) | `src/data/viewNotes.ts` | A differentiator. Show it on the seat card |
| Price categories, filters, legend, availability colours | `src/data/tickets.ts`, `src/ui/legend.ts`, `src/ui/panel.ts` | The data moves to the server. The UI stays |
| Adaptive quality (Low/High), adaptive resolution, 60 fps on Iris Xe | `src/scene/quality.ts` | Keep |
| Demo checkout, with a hold timer, booking reference and ticket code | `src/ui/checkout.ts`, `src/data/orders.ts` | Replace with real reservations, Razorpay and QR codes. Keep the layout |
| Facilities (gates, exits, washrooms, parking) and food to the seat | `src/data/facilities.ts`, `src/ui/foodOrder.ts` | Keep as event-day extras |
| Venue picker | `src/ui/venuePicker.ts` | Replaced by event discovery. Still useful in the admin preview |

### 2.3 Gaps between today and the brief

| Brief asks for | Today | Gap |
|---|---|---|
| Accounts, roles (customer, organizer, admin) | None | Whole module |
| Events, shows, cities, categories, search | Venues only | Whole module |
| Seat availability that is real and specific to each event | Deterministic mock per venue | Inventory per event in Postgres, server-side holds, realtime |
| Multi-seat selection, with the five seat colours | One seat or one box at a time, coloured by price | Multi-select and an availability colour mode |
| A 2D seat-map fallback | None | New component, fed from the same section and seat data |
| Payment, verification, refunds | Demo only | Razorpay orders, signature check, webhooks, refunds |
| QR tickets, check-in | An SVG code with no meaning | Signed QR and a scanner page |
| Admin and organizer apps | None | Two new apps on the same backend |
| SEO, SSR, sitemap, structured data | A single-page app | Needs a server-rendered framework for the marketplace pages |
| GLTF/GLB stadium models | Procedural geometry only | Optional GLB "shell" per stadium, loaded lazily (architecture section 4.4) |

### 2.4 Decision on the 3D stack (summary; see ADR-1 in the architecture)

The brief lists React Three Fiber. The existing engine is plain Three.js, and its hard parts are already solved and tested: 54,000 instanced seats, sightlines, camera clearance and adaptive quality.

**Decision:** keep the engine in plain Three.js, move it into its own package with a small typed API, and mount it from React with a thin client component. Use R3F and Drei only for new, smaller 3D pieces where they help, such as the hero model on the home page.

Rewriting the engine in R3F would cost weeks, put a React reconciler in the hot path of 54,000 instances, and risk the work that makes the product different, for no gain the user can see.

---

## 3. Installed Claude Code skills used for this work

| Skill | Used for |
|---|---|
| `replica-skill:replica-recon` | This analysis (section 4) and the feature matrix in `replica/features.csv` |
| `replica-skill:replica-architect`, `replica-backend`, `replica-design`, `replica-build`, `replica-test`, `replica-diff`, `replica-brand` | Later phases, as the roadmap lists |
| `ditto` | Only for our own visual reference pages. It will not be used to rebuild BookMyShow's look (section 4.8) |
| `threejs-webgl`, `react-three-fiber`, `blender-web-pipeline` | 3D engine work and the GLB asset pipeline |
| `supabase:supabase`, `supabase:supabase-postgres-best-practices`, `database-migrations`, `postgres-patterns` | Schema, RLS and atomic reservation functions |
| `e2e-testing`, `webapp-testing`, `browser-qa` | Playwright suites |
| `seo`, `schema`, `security-review` | Phases 7 and 8 |
| `nextjs-turbopack`, `vercel-react-best-practices` | The web app |

---

## 4. Recon: the public BookMyShow experience

Method: I read public pages in a browser at human speed on 2026-12-12, with the city set to Bengaluru. I did no scraping, did not read their code or network calls, did not log in, and stopped at every login wall. Reference screenshots are not committed. We copy patterns and flows, never their copy, images, logo, colours or code.

### 4.1 Sources

| # | Source | URL | Notes |
|---|---|---|---|
| 1 | Home, before a city is set | https://in.bookmyshow.com/ | Opens a city picker modal on the first visit |
| 2 | Home for a city | https://in.bookmyshow.com/explore/home/bengaluru | Rails of content |
| 3 | Sports listing | https://in.bookmyshow.com/explore/sports-bengaluru | Filter sidebar and a grid |
| 4 | Event detail (sports) | https://in.bookmyshow.com/sports/shoot-out/et2sxvsn23 | Info card and a Book Now button |
| 5 | Event: pick a date and time | …/date-time/ETSI | Booking step 1 of 3 |
| 6 | Event: pick tickets | …/ticket/ETSI/12310 | Step 2 of 3. Login is required to go on |
| 7 | Movies listing | https://in.bookmyshow.com/explore/movies-bengaluru | Filters for language, genre and format |
| 8 | Movie detail | https://in.bookmyshow.com/movies/bengaluru/ramayana/ET00451914 | Rating, formats, Book tickets |
| 9 | Movie showtimes | …/buytickets/ET00451914/20261212 | Date strip, then cinemas, each with showtimes |
| 10 | Cinema seat layout | …/seat-layout/ET00451914/SSNR/13461/20261212 | Seat count picker, then a 2D map by price band |

Not reached because they are behind a login: payment, confirmation, profile, booking history. These flows are inferred from the steps before them and from common practice, and marked as guesses below.

### 4.2 Core loop

Find something to do in your city, pick a time, pick seats or a ticket type, and pay in under two minutes.

### 4.3 Screens

| ID | Screen | Route or how you reach it | Purpose | Key components | States seen |
|---|---|---|---|---|---|
| S01 | City picker | A modal on the first visit; city name in the header | Sets the city for all listings | Search input, "Detect my location", grid of popular city icons, "View all cities" | Open, first visit |
| S02 | Home | `/explore/home/{city}` | Discovery | Header (logo, search, city, sign in, menu), category nav, hero carousel of offer banners, horizontal rails (recommended, live-event categories, outdoor events, premieres) | Filled, loading (placeholder image while banners load) |
| S03 | Category listing | `/explore/{category}-{city}` | Browse one vertical | Collapsible filter groups on the left (type, date, more filters, price), chips across the top, poster grid (title, venue, sub-type, "₹ from"), "Browse by venues" | Filled |
| S04 | Event detail | `/{vertical}/{slug}/{code}` | Decide | Title, share, hero image, interest count with an "I'm interested" button, info card (date, duration, age limit, language, venue, price, availability, Book Now), About, M-ticket note, terms, "You may also like" | Filled |
| S05 | Date and time | `…/date-time/{venue}` | Pick a show | 3-step progress bar, venue strip, legend (available / fast filling / sold out), date chips, time chips, sticky Proceed bar | Proceed disabled until a time is picked |
| S06 | Ticket types | `…/ticket/{venue}/{session}` | Pick quantities | Ticket type cards with an Add stepper, "up to 10 tickets", sticky "Login to book" bar | Login wall |
| S07 | Movie detail | `/movies/{city}/{slug}/{code}` | Decide | Poster with trailer, rating, runtime, genres, certificate, formats, languages, Book tickets, About, cast | Filled |
| S08 | Language and format | A modal on S07 | Pick a version | Groups by language with format chips | Open |
| S09 | Showtimes | `/movies/{city}/{slug}/buytickets/{code}/{yyyymmdd}` | Pick a cinema and time | Date strip, filter pills (format, price range, other filters, time, sort), legend, cinema rows (favourite, "cancellation available") with time chips | Filled, "Show has already started" confirm dialog |
| S10 | Seat count | A modal on S11 | Number of seats first | Picker 1–10 with an illustration, price bands with availability, Select seats | Open |
| S11 | Seat layout | `/movies/{city}/seat-layout/{code}/{cinema}/{session}/{date}` | Pick seats | Header (title, cinema, date, time), session chip, 2D grid by price band with row letters, aisles, zoom in/out, legend (available / sold / bestseller / selected), offer strip, "N tickets" button | Filled |
| S12 | Sign in | From S06 and S11 | Auth | Phone or email with OTP, Google (guess) | Not reached |
| S13 | Review and pay | Step 3 of 3 | Order summary, fees, offers, payment | Not reached; inferred |
| S14 | Confirmation and ticket | After payment | M-ticket with a QR code | Not reached; inferred |
| S15 | Profile and bookings | Header menu | History, cancellations | Not reached; inferred |
| S16 | Offers | `/offers` (header link) | Bank and wallet offers | Not visited |

### 4.4 Flows

```
F01 Pick a city
    S01 -> S02
    happy path clicks: 1
    edge: location denied, a city with no events

F02 Book a stadium or live event (ticket types, no seats)
    S02/S03 -> S04 -> S05 -> S06 -> S12 -> S13 -> S14
    happy path clicks: about 7 (card, Book Now, time, Proceed, Add, Login, Pay)
    edge: sold out, fast filling, more than 10 tickets, login wall in the middle of the flow

F03 Book a movie (seats)
    S03 -> S07 -> S08 -> S09 -> S10 -> S11 -> S12 -> S13 -> S14
    happy path clicks: about 9
    edge: show already started, seats taken while choosing, a single seat left stranded between taken seats

F04 Our version for a stadium event (the number to beat: 7 clicks to the payment sheet)
    Event -> Show -> 3D stadium (section) -> seats -> Reserve (hold starts) -> sign in if needed -> Pay -> QR ticket
```

### 4.5 Components seen

| Component | Variants | States | Used on |
|---|---|---|---|
| Header | Desktop, and mobile with a menu | Signed out | All |
| City picker | Modal | Search, detect location | S01 |
| Banner carousel | Hero | Auto-advance, arrows, dots | S02, S03 |
| Content rail | Posters, category tiles, event cards | Scroll arrow | S02 |
| Poster card | Movie (rating or likes, "promoted" tag), event (date strip) | Hover | S02, S03 |
| Filter group | Collapsible chip set | Selected, clear | S03, S07 |
| Chip | Filter, date, time | Default, selected, disabled, sold out | S03, S05, S09 |
| Info card | With a sticky CTA | Available | S04 |
| Stepper bar | 3 steps | Current, done | S05, S06 |
| Sticky action bar | Proceed, Login to book | Disabled, enabled | S05, S06 |
| Quantity stepper | Add, then − n + | Up to 10 | S06 |
| Seat map 2D | Price bands, rows, aisles | Available, sold, bestseller, selected; zoom | S11 |
| Modal | Confirm, picker | | S08, S09, S10 |
| Legend | Dots | | S05, S09, S11 |

### 4.6 Design observations (pattern level only)

- Light theme, white cards on a pale grey page. One saturated brand colour is used for the primary CTA, selection and links. Green means available, amber means filling fast, grey means sold.
- Dense information: posters are about 2:3, with two lines of metadata under each.
- The booking steps are full-screen and focused, with no site navigation, a back arrow, and a sticky bottom action bar.
- Commerce runs all through the page: offer banners, "promoted" tags, bank offers on the seat page.
- Loading uses grey placeholder images, not spinners.

Our direction differs on purpose (the brief asks for this): a dark, cinematic theme with photography, restrained glass on overlays only, and the 3D stadium as the hero of stadium events.

### 4.7 Inferred data model (evidence and confidence)

```
City         id, name, slug, state, lat/lng, is_popular       evidence: S01            confidence: high
Event        id, code, title, slug, category, genres[], languages[], formats[], certificate,
             duration, age_limit, description, images, interest_count                evidence: S04, S07  high
Venue        id, name, area, city, address                      evidence: S04, S09       high
Show/Session id, event_id, venue_id, starts_at, format, language, status
             (available | filling | sold out), cancellation_allowed                  evidence: S05, S09  high
TicketType   id, session_id, name, price, max_per_order (10)    evidence: S06            high
SeatLayout   bands (name, price) -> rows (letter) -> seats (number, status, bestseller), aisles
                                                                evidence: S10, S11       high
Booking      id, user, session, seats or ticket lines, fees, offer, status, m-ticket QR
                                                                evidence: S06 "M-ticket" note   medium (guess on fields)
Offer        id, bank or wallet, terms, code                   evidence: banners, S11 strip     medium
```

### 4.8 What we will not copy

- Name, logo, colours, illustrations, banner art, posters, icons and copy.
- Real events, prices and images. We seed fictional events with photography we own or that is licensed for this use.
- Their bank and wallet partner deals, their content catalogue (licensed film listings) and their user base. These are `skip` rows in `replica/features.csv`.
- Any internal API or code. We did not inspect any.

---

## 5. Risks and open questions

| # | Item | Why it matters | Proposed handling |
|---|---|---|---|
| 1 | Product name and brand | Trademark (section 1) | Working name "Grandstand" until `/replica-brand` |
| 2 | Supabase project | Needs your account. A new project may cost money | Create it through the connected Supabase connector after you confirm the org and cost |
| 3 | Razorpay | Needs a Razorpay account and **test-mode** keys from you. Live mode needs KYC | Test mode until you go live. The secret is kept only in Supabase secrets |
| 4 | Google sign-in | Needs a Google Cloud OAuth client | You create it; we configure Supabase Auth |
| 5 | Vercel | The Vercel GitHub app has no access to `jagan25-mj/3D_Booking_System` (seen during deploy) | Grant access, or keep Render and run the Next.js app as a Render web service |
| 6 | Realtime at stadium scale | 54,000 seats per event; many viewers at on-sale time | Snapshot plus deltas, and Broadcast-from-database (architecture section 5.3) |
| 7 | Event photography | "High-quality event photography" | Use licensed stock or your own images; never theirs |
| 8 | Real venues | Real stadium names and layouts carry IP and accuracy risks | Keep the "approximate" labels, as today |
| 9 | Payments, tax, refunds law | GST on convenience fees, Consumer Protection (E-Commerce) Rules | Fees and GST are shown as separate lines; refund policy text needs legal review |

---

## 6. Size

| | Count |
|---|---|
| Screens (customer, admin and organizer) | 31 (customer 13, admin 10, organizer 8) |
| Core flows | 12 |
| Database tables | 17 from the brief (users is Supabase's auth.users) plus 6 support tables |
| Hard parts | atomic holds under contention; realtime for 54,000 seats; payment verification and webhooks; QR signing and check-in; SSR for SEO next to a heavy WebGL client |

Size: **L** (a quarter of focused work for a small team). The roadmap splits it into 9 phases, each shipped and tested on its own.
