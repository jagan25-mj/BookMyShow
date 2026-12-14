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
