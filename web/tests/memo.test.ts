import { test } from "node:test";
import assert from "node:assert/strict";
import { forget, memo } from "../lib/memo.ts";

test("concurrent misses share one load, then the value is reused", async () => {
  let calls = 0;
  const load = async () => { calls++; await new Promise((r) => setTimeout(r, 20)); return calls; };
  const out = await Promise.all(Array.from({ length: 50 }, () => memo("k1", 1000, load)));
  assert.deepEqual(new Set(out), new Set([1]));
  assert.equal(await memo("k1", 1000, load), 1);
  assert.equal(calls, 1);
});

test("expires after the TTL and can be forgotten", async () => {
  let n = 0;
  const load = async () => ++n;
  assert.equal(await memo("k2", 10, load), 1);
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(await memo("k2", 10, load), 2);
  forget("k2");
  assert.equal(await memo("k2", 10_000, load), 3);
});

test("a failed reload serves the last good value", async () => {
  assert.equal(await memo("k3", 5, async () => "good"), "good");
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(await memo("k3", 5, async () => { throw new Error("db down"); }), "good");
});

test("a first load that fails is not cached", async () => {
  await assert.rejects(memo("k4", 1000, async () => { throw new Error("x"); }));
  assert.equal(await memo("k4", 1000, async () => "ok"), "ok");
});
