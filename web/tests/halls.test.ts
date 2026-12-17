import { test } from "node:test";
import assert from "node:assert/strict";
import { buildHall, modelSeatCount, parseLayout, SAMPLE_LAYOUT } from "../lib/halls/layout.ts";
import { parseShowUpload } from "../lib/halls/upload.ts";
import { rowLetters, singleScreen, STANDARD_HALLS, standardHall } from "../lib/halls/standard.ts";

const ok = (text: string) => {
  const r = parseLayout(text);
  if (!r.ok) throw new Error(r.error);
  return r;
};

test("layout: rows, aisles, gaps, empty blocks and price categories", () => {
  const r = ok(`Stalls\nA: 2 . 5 | 10 | 7 : d\nB: - | 10 | 7\nBalcony (wide seats)\nA: 8 : A`);
  assert.equal(r.seats, 7 + 10 + 7 + 10 + 7 + 8);
  const [stalls, balcony] = r.layout.levels;
  assert.deepEqual(stalls.rows[0].blocks, [[2, -1, 5], [10], [7]]);
  assert.equal(stalls.rows[0].category, "D");
  assert.equal(stalls.rows[1].blocks[0], null);
  assert.equal(stalls.rows[1].category, "C");
  assert.equal(balcony.wide, true);
  assert.equal(balcony.name, "Balcony");
});

test("layout: rows before any level go in Stalls; mistakes name their line", () => {
  assert.equal(ok("A: 10").layout.levels[0].name, "Stalls");
  const bad = (t: string, re: RegExp) => {
    const r = parseLayout(t);
    assert.equal(r.ok, false);
    if (!r.ok) assert.match(r.error, re);
  };
  bad("A: 10\nA: 10", /Line 2: Stalls already has a row A/);
  bad("A: 10 x", /Line 1: "x" isn't/);
  bad("A: 10 : E", /A, B, C or D/);
  bad("A: 90", /most a row can have/);
  bad("Stalls\nBalcony\nA: 4", /Stalls has no rows/);
  bad("One\nA: 1\nTwo\nA: 1\nThree", /at most 2 levels/);
  bad("", /Type the hall's rows/);
});

test("hall: a 3 x 7-seat, 12-row screen matches the medium template's room and rows", () => {
  const rows = "ABCDEFGHIJKL".split("").map((l) => `${l}: 7 | 7 | 7`).join("\n");
  const { model, sections } = buildHall(ok(rows).layout, "Screen 1");
  assert.equal(model.pitch.length, 18);
  assert.equal(model.pitch.width, 12);
  assert.deepEqual(model.shell.shape, { sx: 8, sz: 5.5, r0: 2 });
  const tier = model.shell.stands[0]!.tiers[0];
  assert.equal(tier.backD, 12.6);
  assert.equal(tier.topY, 8.387);
  assert.equal(model.sections.length, 3);
  assert.equal(sections.map((s) => s.name).join(", "), "Stalls · Left · Rows A–L, Stalls · Centre · Rows A–L, Stalls · Right · Rows A–L");
  const front = model.sections[1].rows[0].seats;
  assert.deepEqual(front[0].slice(2, 4), [0.3, 8]); // same tread and depth as the template's front row
  assert.equal(front[3][1], 0); // centre seat on the centre line
  // Seats count on along the row across the aisles.
  assert.deepEqual(model.sections[2].rows[0].seats.map((s) => s[0]), [15, 16, 17, 18, 19, 20, 21]);
  assert.equal(modelSeatCount(model), 252);
});

test("hall: blocks line up on their aisles; a full-width back row is centred", () => {
  const { model } = buildHall(ok("A: 5 | 10 | 5\nB: 7 | 10 | 7\nC: 24").layout, "Screen");
  const xs = (sec: number, row: number) => model.sections[sec].rows[row].seats.map((s) => s[1]);
  // Left block: right-aligned to the aisle, so row A's last seat is level with row B's.
  assert.equal(xs(0, 0).at(-1), xs(0, 1).at(-1));
  // Right block: left-aligned.
  assert.equal(xs(2, 0)[0], xs(2, 1)[0]);
  const back = model.sections.at(-1)!;
  assert.equal(back.rowOffset, 2);
  assert.equal(back.rows[0].label, "C");
  assert.ok(Math.abs(back.rows[0].seats[0][1] + back.rows[0].seats.at(-1)![1]) < 0.02);
});

test("hall: sections split where the price changes, and a balcony sits above and behind", () => {
  const { model, sections } = buildHall(ok(SAMPLE_LAYOUT + "\nBalcony\nA: 10 | 10 : A\nB: 10 | 10 : A").layout, "Screen 2");
  assert.deepEqual(sections.map((s) => s.category), ["D", "D", "D", "C", "C", "C", "B", "B", "B", "A", "A", "A", "A", "A"]);
  const [stalls, balcony] = model.shell.stands[0]!.tiers;
  assert.ok(balcony.frontD > stalls.backD && balcony.frontY > stalls.topY);
  const balconySeat = model.sections.find((s) => s.tier === 2)!.rows[0].seats[0];
  assert.equal(balconySeat[2], balcony.rowY[0]);
  // Every seat inside the room's side walls.
  const half = model.shell.shape.sx;
  for (const s of model.sections) for (const r of s.rows) for (const seat of r.seats) assert.ok(Math.abs(seat[1]) <= half - 0.5);
  // Section ids are unique, as seat ids are built from them.
  assert.equal(new Set(model.sections.map((s) => s.id)).size, model.sections.length);
});

test("hall: a long single-screen stalls stays a believable height", () => {
  const rows = Array.from({ length: 30 }, (_, i) => `R${i + 1}: 12 | 12 | 12`).join("\n");
  const { model } = buildHall(ok(rows).layout, "Main");
  assert.ok(model.shell.stands[0]!.tiers[0].topY < 12);
  assert.ok(model.pitch.length >= 2 * (Math.max(...model.sections.flatMap((s) => s.rows.flatMap((r) => r.seats.map((x) => Math.abs(x[1]))))) + 1));
});

const ctx = {
  screens: [{ id: "s1", name: "Screen 1" }, { id: "s2", name: "Screen 2" }, { id: "s3", name: "IMAX" }],
  films: [{ id: "f1", title: "Dhurandhar" }, { id: "f2", title: "Avatar: Fire and Ash" }, { id: "f3", title: "Avatar: The Way of Water" }],
};

test("upload: a week of shows from one line, prices filled down the categories", () => {
  const r = parseShowUpload("dates, screen, film, language, format, times, prices\n2026-12-18..2026-12-24, screen 1, dhurandhar, Hindi, 2d, 10:00 13:30 9:15, A=350 C=180", ctx);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.shows.length, 21);
  assert.deepEqual(r.shows[0], { date: "2026-12-18", time: "09:15", screenId: "s1", movieId: "f1", language: "Hindi", format: "2D", prices: [350, 350, 180, 180], line: 2 });
  assert.equal(r.shows.at(-1)!.date, "2026-12-24");
});

test("upload: tab-separated lines from a spreadsheet, a film by the start of its title", () => {
  const r = parseShowUpload("2026-12-20\tIMAX\tAvatar: Fire\tEnglish\tIMAX 3D\t12:00\t500", ctx);
  assert.equal(r.ok, true);
  if (r.ok) assert.deepEqual([r.shows[0].movieId, r.shows[0].screenId, r.shows[0].prices], ["f2", "s3", [500, 500, 500, 500]]);
});

test("upload: every bad line is reported at once", () => {
  const r = parseShowUpload(
    ["2026-02-30, Screen 1, Dhurandhar, Hindi, 2D, 10:00, 200", "2026-12-18, Screen 9, Avatar, Hindi, 2D, 25:00, X=1", "2026-12-18, Screen 1, Dhurandhar, Hindi, 2D", "2026-12-18, Screen 2, Dhurandhar, Hindi, 2D, 10:00, 200", "2026-12-18, Screen 2, Dhurandhar, Telugu, 2D, 10:00, 200"].join("\n"),
    ctx,
  );
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.match(r.errors[0], /^Line 1: "2026-02-30" isn't a real date/);
  assert.match(r.errors[1], /^Line 2: no screen called "Screen 9"; "Avatar" matches more than one film; give the full name; "25:00" isn't a 24-hour time like 13:30; "X=1" isn't a price/);
  assert.match(r.errors[2], /^Line 3: expected 7 fields/);
  assert.match(r.errors[3], /^Lines 4 and 5 both start a show on the same screen at 10:00 on 2026-12-18/);
});

test("layout: recliner rows are wider, deeper and named", () => {
  const r = ok("A: 7 | 12 | 7 : D\nB: 4 | 8 | 4 : A recliner");
  assert.equal(r.layout.levels[0].rows[1].recliner, true);
  assert.equal(r.layout.levels[0].rows[1].category, "A");
  const { model, sections } = buildHall(r.layout, "Screen");
  const front = model.sections[1].rows[0].seats;
  const back = model.sections.find((s) => s.rows[0].label === "B" && s.id === "5")!.rows[0].seats;
  assert.ok(back[1][1] - back[0][1] > 0.9 && front[1][1] - front[0][1] < 0.6);
  assert.equal(Math.round((back[0][3] - front[0][3]) * 100) / 100, 1.05); // row A's depth in front of the recliners
  assert.match(sections[4].name, /^Stalls · Recliners · Centre · Row B$/);
  assert.equal(parseLayout("A: 4 : recliner").ok, true);
  assert.equal(parseLayout("A: 4 : Z recliner").ok, false);
});

test("standard halls: rows lettered from the screen without I or O, cheapest in front, recliners at the back", () => {
  assert.equal(rowLetters(26).join(""), "ABCDEFGHJKLMNPQRSTUVWXYZAAAB");
  for (const [name, text] of Object.entries(STANDARD_HALLS)) {
    const r = ok(text);
    const rows = r.layout.levels[0].rows;
    assert.ok(!rows.some((x) => /[IO]/.test(x.label)), name);
    if (name !== "hall-lounge") {
      assert.equal(rows[0].label, "A");
      assert.equal(rows[0].category, "D", `${name} front row`);
      // Never cheaper further back.
      const rank = (c: string) => "DCBA".indexOf(c);
      rows.forEach((x, i) => i && assert.ok(rank(x.category) >= rank(rows[i - 1].category), `${name} row ${x.label}`));
    }
    if (["hall-s", "hall-m", "hall-l"].includes(name)) assert.equal(rows.at(-1)!.recliner, true, name);
    buildHall(r.layout, name);
  }
  const sizes = Object.fromEntries(Object.entries(STANDARD_HALLS).map(([k, t]) => [k, ok(t).seats]));
  assert.ok(sizes["hall-s"] < sizes["hall-m"] && sizes["hall-m"] < sizes["hall-l"] && sizes["hall-l"] < sizes["hall-xl"]);
});

test("standard halls: a single screen follows its published capacity, balcony dearest", () => {
  for (const cap of [300, 700, 1200]) {
    const r = ok(singleScreen(cap));
    assert.ok(Math.abs(r.seats - cap) / cap < 0.1, `${cap} -> ${r.seats}`);
    assert.equal(r.layout.levels[1].name, "Balcony");
    assert.ok(r.layout.levels[1].rows.every((x) => x.category === "A"));
  }
  assert.equal(standardHall("hall-single", 450), singleScreen(450));
  assert.equal(standardHall("hall-unknown"), STANDARD_HALLS["hall-m"]);
});
