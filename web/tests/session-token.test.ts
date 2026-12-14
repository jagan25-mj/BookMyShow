import { test } from "node:test";
import assert from "node:assert/strict";
import { bearerFrom, isSessionToken, statusFor, tokenFromSetCookie } from "../lib/session-token.ts";

const TOKEN = "mOdJhCZVTQLLHrVrwP2xcpBUxRjH82WF.mHlXjOWNzQZPmaFKTJws%2FVm9PD5%2FKijA1Kj%2FxA6LxgA%3D";

test("accepts Neon Auth's signed session cookie value and nothing else", () => {
  assert.equal(isSessionToken(TOKEN), true);
  assert.equal(isSessionToken("mOdJhCZVTQLLHrVrwP2xcpBUxRjH82WF"), false); // unsigned id alone
  assert.equal(isSessionToken(`${TOKEN}; Path=/`), false);
  assert.equal(isSessionToken("a.b"), false);
  assert.equal(isSessionToken(`x${"a".repeat(400)}.${"b".repeat(20)}`), false);
  assert.equal(isSessionToken(123), false);
});

test("reads the token from the auth server's Set-Cookie", () => {
  const sc = [`__Secure-neon-auth.session_token=${TOKEN}; Max-Age=604800; Path=/; HttpOnly; Secure; SameSite=None; Partitioned`];
  assert.equal(tokenFromSetCookie(sc), TOKEN);
  assert.equal(tokenFromSetCookie(["other=1; Path=/"]), null);
  assert.equal(tokenFromSetCookie([]), null);
});

test("takes only a well-formed Bearer header", () => {
  assert.equal(bearerFrom(`Bearer ${TOKEN}`), TOKEN);
  assert.equal(bearerFrom(`bearer ${TOKEN}`), TOKEN);
  assert.equal(bearerFrom(TOKEN), null);
  assert.equal(bearerFrom("Bearer nope"), null);
  assert.equal(bearerFrom(null), null);
});

test("maps booking error codes to HTTP statuses", () => {
  assert.equal(statusFor("AUTH_REQUIRED"), 401);
  assert.equal(statusFor("SEAT_UNAVAILABLE"), 409);
  assert.equal(statusFor("HOLD_EXPIRED"), 409);
  assert.equal(statusFor("PAYMENT_REQUIRED"), 402);
  assert.equal(statusFor("RATE_LIMITED"), 429);
  assert.equal(statusFor("BAD_SEAT_COUNT"), 400);
  assert.equal(statusFor("UNKNOWN"), 500);
});
