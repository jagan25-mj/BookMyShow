// node --test --experimental-strip-types tests/safe-next.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { safeNext } from "../lib/safe-next.ts";

test("keeps paths on this site", () => {
  for (const p of ["/", "/book/abc", "/bookings?new=1", "/events/x#y"]) assert.equal(safeNext(p), p);
});

test("rejects other sites and odd input", () => {
  for (const p of ["//evil.com", "/\\evil.com", "/%5Cevil.com", "/%2F/evil.com", "/\tevil", "https://evil.com", "evil", "", "/%E0%A4%A"]) {
    assert.equal(safeNext(p), "/", p);
  }
  assert.equal(safeNext(["/a", "/b"]), "/");
  assert.equal(safeNext(undefined), "/");
  assert.equal(safeNext("/" + "a".repeat(600)), "/");
});
