# Grandstand web app

The ticketing site around the 3D seat picker: movies and showtimes, sports and live events,
email sign-in, seat holds, bookings with QR tickets, an organizer dashboard with ticket
check-in, and an admin page. Every event, film and venue is fictional. No payment is taken:
confirming a booking records it as "payment not required".

Stack: Next.js 16 (App Router), Tailwind 4, Neon Postgres, Neon Auth (email and password).

## Run it locally

1. Build the 3D viewer into `public/engine` (from the repository root):

   ```
   npm ci
   npm run build:embed
   ```

2. Create `web/.env.local` (never commit it):

   ```
   DATABASE_URL=postgresql://…pooler…/neondb?sslmode=verify-full&channel_binding=require
   DATABASE_URL_UNPOOLED=postgresql://…/neondb?sslmode=verify-full&channel_binding=require
   NEON_AUTH_BASE_URL=https://…neonauth…/neondb/auth
   NEON_AUTH_COOKIE_SECRET=<at least 32 random characters>
   TMDB_API_KEY=<optional: your free TMDB key, for films now showing in India and their posters>
   THESPORTSDB_KEY=<optional: a paid TheSportsDB key; the free key is used without it>
   ```

3. Set up the database and fake data, then start the site:

   ```
   cd web
   npm ci
   node --env-file=.env.local scripts/migrate.mjs
   node --env-file=.env.local scripts/seed.mjs --reset
   npm run dev
   ```

4. Sign up on the site, then make that account an admin:

   ```
   node --env-file=.env.local scripts/make-admin.mjs you@example.com
   ```

## Real places and live data

Nothing here is scraped from another ticketing site. Each source is open or licensed:

| What | Source | Refreshed | Key |
|---|---|---|---|
| Films now showing and coming soon in India, posters | [TMDB](https://www.themoviedb.org/) | every 6 hours | `TMDB_API_KEY` (free). Without it, a short list of real releases from Wikipedia, with generated posters |
| Cinemas around each city | [OpenStreetMap](https://www.openstreetmap.org/) via the Overpass API | weekly per city | none |
| Stadiums and their capacities | Wikipedia lists, kept in `lib/catalog/stadiums.ts` | with each release | none |
| ISL, Indian Football League and IPL fixtures for the next 14 days | [TheSportsDB](https://www.thesportsdb.com/) | every 6 hours | free key built in; `THESPORTSDB_KEY` for a paid one |

The cities (with coordinates) are in `lib/catalog/cities.ts`; the site picks the nearest one from
the visitor's location. Data loads when people browse (`lib/live/refresh.ts`, after the response
is sent), so a new city takes a minute to fill the first time. Admin → Live data shows when each
source was last read and can read it again.

What is approximate, and says so on the site:

- **Hall layouts.** Real seat plans of cinema screens aren't published. Each screen gets the
  nearest of six hall templates (`src/config/real/halls.ts`: lounge, small, medium, large,
  large-format, and a single-screen theatre with a balcony), from the screen count and capacity
  mapped in OpenStreetMap, or from the kind of cinema when they aren't mapped.
- **Showtimes.** Cinemas don't publish schedules openly. Until a cinema adds its own (Organizer →
  New event → Cinema showtimes), each screen gets a sample schedule of real films in release,
  marked "sample". Real shows replace that day's sample shows.
- **Stadium shapes.** Every catalog stadium's 3D bowl holds its published capacity (within 1%;
  `scripts/tune-real-stadiums.ts` sizes them), but the stands are generic, not each ground's own.
  A stadium's seat map is built in the database the first time an event is scheduled there.
- **Fixtures.** Dates and kick-off times are TheSportsDB's and can change; ticket prices are
  Grandstand's own.

Seat inventory for a show or match is created when someone first opens its seat map
(`ensure_event_inventory`), and past sample shows that sold nothing are removed, so the
database stays small however many shows are listed.

## How booking stays correct

The browser never decides who gets a seat. All seat state lives in `event_seat_inventory`
and changes only through database functions (`db/migrations/002_functions.sql`):

- `hold_seats` holds every requested seat or none, for 10 minutes, one hold per person per show.
- `confirm_booking` turns the holder's own hold into a booking and issues one ticket per seat.
- `cancel_booking` voids the tickets and puts the seats back on sale.
- `check_in` lets each ticket in once.

The seat map polls `/api/events/<id>/seats` every 4 seconds, so seats others take turn
orange (held) or red (booked) without a reload.

## Tests

```
node --env-file=.env.local --test tests/db.test.mjs   # booking rules against the real database
```

## Deploying

Build command from the repository root:
`npm ci && npm run build:embed && npm ci --prefix web && npm run build --prefix web`,
then `npm start --prefix web`. Add the production address to Neon Auth's trusted domains.

## Mobile app API

The Android and iOS app (`../mobile`) uses the JSON API under `/api/mobile/*`, with the same
accounts and booking rules as the site. Signing in through `/api/mobile/auth/sign-in` returns
Neon Auth's signed session token, which the app keeps in the phone's keychain and sends as
`Authorization: Bearer <token>`; the server checks it with Neon Auth (cached for a minute), so
signing out or an expired session stops it everywhere. Booking steps share `lib/booking-core.ts`
with the site's server actions.

Two bare pages serve the app's web views: `/m/seat-map/<event id>` (the 3D seat map, driven by
the app over `postMessage`) and `/m/pay` (Razorpay Checkout for an order the API created).

## Linking the site and the app

The site points people to the app ("Get the app" on the home page, in the footer, on My bookings,
on the booking confirmation and in the confirmation email, a QR code on desktop, and a
banner on phones), and event, film and ticket links open in the app when it's installed.
Set these on the host once the store listings exist; until then the prompts lead to `/app`,
which says the app is coming soon, and the phone banner stays hidden:

| Variable | What it turns on |
| --- | --- |
| `APP_STORE_URL`, `PLAY_STORE_URL` | Store buttons, and the phone banner for that store |
| `IOS_APP_ID` | Safari's own "Open in app" banner (numeric App Store id) |
| `APPLE_TEAM_ID` (+ `IOS_BUNDLE_ID`) | `/.well-known/apple-app-site-association`, for iOS Universal Links |
| `ANDROID_CERT_SHA256` (+ `ANDROID_PACKAGE`) | `/.well-known/assetlinks.json`, for Android App Links (fingerprints from Play Console › App integrity, comma separated) |

Bundle id and package default to `com.grandstand.tickets`, as in `mobile/app.json`.
