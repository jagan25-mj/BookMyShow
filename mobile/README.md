# Grandstand mobile app

The Android and iOS app for Grandstand: browse films and live events, search, pick seats in
the same 3D venue as the website, hold them for 10 minutes, pay, and keep QR tickets on the
phone so they open at the gate without a signal.

Built with Expo SDK 58 (React Native 0.88, Expo Router, TypeScript). It talks to the Next.js
site in `../web` through `/api/mobile/*`, with the same accounts, seat holds and bookings as
the website.

## How it fits together

| Part | Where | Notes |
| --- | --- | --- |
| Screens | `src/app/` | Home, Search, Tickets, Profile tabs; film, event, booking, payment, sign-in screens |
| API client | `src/lib/api.ts` | Every call, with typed answers and stable error codes |
| Sign-in | `src/lib/auth.tsx` | Neon Auth session token kept in the Keychain / Keystore (expo-secure-store) |
| Offline tickets | `src/lib/tickets.tsx`, `src/lib/offline-tickets.ts` | Upcoming bookings saved on the phone; synced on launch, on return to the app and after booking |
| 3D seat map | `src/app/book/[id].tsx` | A web view of `/m/seat-map/<event>` on the site, which runs the same engine as the website |
| Payment | `src/app/pay.tsx` | Razorpay Checkout in a web view (`/m/pay`); the server checks every payment with Razorpay |

The app never decides who gets a seat: holds and bookings go through the same database
functions as the website, and the QR code on each ticket is the ticket's code from the server
(drawn on the phone, so it needs no connection).

## Run it

```
cd mobile
npm ci
npx expo start
```

Scan the QR code with a development build of the app (see below). To use a local copy of the
site instead of the live one, start it (`cd ../web && npm run dev`) and run
`EXPO_PUBLIC_API_URL=http://<your computer's LAN IP>:3000 npx expo start`.

The app uses native modules that Expo Go may not include for this SDK (secure storage, web
view, SVG), so use a development build: `npx expo run:android` / `npx expo run:ios` on a
computer with Android Studio or Xcode, or `npx eas-cli build --profile development`.

## Checks

```
npm run typecheck
npm run lint
npm test
npx expo export --platform android --platform ios   # bundles the app exactly as a store build would
```

CI runs all four on every pull request (`.github/workflows/ci.yml`, job `mobile`).

## Build for the stores

Builds and store uploads go through EAS (Expo's build service). Store accounts and EAS
paid plans are the client's to set up:

1. An Expo account, then `npx eas-cli login` and `npx eas-cli init` (this writes the project id
   into `app.json`).
2. Set the bundle identifiers in `app.json` (`ios.bundleIdentifier`, `android.package`,
   now `com.grandstand.tickets`) to the client's own, and replace the icons in
   `assets/images/` with the client's brand.
3. `npx eas-cli build --platform android --profile preview` gives an installable APK for testing.
4. `npx eas-cli build --platform all --profile production`, then `npx eas-cli submit` uploads
   to Google Play (needs a Play Console account) and the App Store (needs an Apple Developer
   account).

`EXPO_PUBLIC_API_URL` in `eas.json` points each build at the site it should use.

## Links between the site and the app

Website links to events (`/events/…`), films (`/movies/…`), seat picking (`/book/…`) and
bookings (`/bookings/…`) open in the app when it's installed, through iOS Universal Links and
Android App Links (`app.config.ts` sets them up for the host in `EXPO_PUBLIC_API_URL`), and
through the `grandstand://` scheme. `src/lib/deep-links.ts` turns each link into the right
screen. For the phones to trust the site, set `APPLE_TEAM_ID` and `ANDROID_CERT_SHA256` on the
server (see `web/README.md`), so it serves the two verification files.

## Server settings the app relies on

- `SITE_URL` on the server must be the public address of the site: the app loads the 3D map
  and the payment page from it.
- Payments switch on for the app at the same time as for the website, when
  `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are set on the server.
- `MOBILE_MIN_VERSION` (optional) is reported by `/api/mobile/config`, so a future app
  version can ask people on very old versions to update.
