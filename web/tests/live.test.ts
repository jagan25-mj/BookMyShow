import { test } from "node:test";
import assert from "node:assert/strict";
import { CITIES, nearestCity } from "../lib/catalog/cities.ts";
import { STADIUMS } from "../lib/catalog/stadiums.ts";
import { certificate, kickoff, matchStadium, screenPlan, slugify, toCinema, toFilm } from "../lib/live/parse.ts";

test("nearest city: Guntur from a point in Guntur, Mumbai from Bandra", () => {
  assert.equal(nearestCity(16.30, 80.45).city.slug, "guntur");
  assert.equal(nearestCity(19.06, 72.83).city.slug, "mumbai");
  assert.ok(nearestCity(16.30, 80.45).km < 5);
});

test("catalog: unique slugs, every stadium's city exists, capacities are real numbers", () => {
  assert.equal(new Set(CITIES.map((c) => c.slug)).size, CITIES.length);
  assert.equal(new Set(STADIUMS.map((s) => s.slug)).size, STADIUMS.length);
  for (const s of STADIUMS) {
    assert.ok(CITIES.some((c) => c.slug === s.city), `${s.slug} city ${s.city}`);
    assert.ok(s.capacity >= 10_000 && s.capacity <= 140_000, s.slug);
  }
  assert.equal(STADIUMS.find((s) => s.slug === "narendra-modi-stadium")?.capacity, 132_000);
});

test("OpenStreetMap cinema: name, centre of a building, mapped and estimated screens", () => {
  const way = toCinema({ type: "way", id: 42, center: { lat: 16.3, lon: 80.4 }, tags: { amenity: "cinema", name: "PVR Guntur", screen: "5", "addr:street": "Lakshmipuram Main Road" } });
  assert.deepEqual([way?.screens, way?.screensKnown, way?.externalId, way?.address], [5, true, "osm:way/42", "Lakshmipuram Main Road"]);
  const multiplex = toCinema({ type: "node", id: 7, lat: 1, lon: 2, tags: { amenity: "cinema", name: "INOX Mall" } });
  assert.deepEqual([multiplex?.screens, multiplex?.screensKnown], [4, false]);
  const single = toCinema({ type: "node", id: 8, lat: 1, lon: 2, tags: { amenity: "cinema", name: "Sri Lakshmi Theatre", capacity: "900" } });
  assert.deepEqual([single?.screens, single?.capacity], [1, 900]);
  assert.equal(toCinema({ type: "node", id: 9, lat: 1, lon: 2, tags: { amenity: "cinema" } }), null);
  assert.equal(toCinema({ type: "node", id: 10, lat: 1, lon: 2, tags: { amenity: "cinema", name: "Old Talkies", disused: "yes" } }), null);
});

test("screen plans: single screens by size, multiplexes with a big screen and a recliner lounge", () => {
  assert.deepEqual(screenPlan({ name: "Sri Lakshmi", brand: null, screens: 1, capacity: null }), [{ name: "Main screen", template: "hall-single" }]);
  assert.equal(screenPlan({ name: "Small", brand: null, screens: 1, capacity: 150 })[0].template, "hall-s");
  const pvr = screenPlan({ name: "PVR IMAX Forum", brand: "PVR", screens: 5, capacity: null });
  assert.equal(pvr.length, 5);
  assert.equal(pvr[0].template, "hall-xl");
  assert.equal(pvr[4].template, "hall-lounge");
});

test("TheSportsDB fixtures: same-named grounds told apart by the home team; times are UTC", () => {
  assert.equal(matchStadium({ strVenue: "Jawaharlal Nehru Stadium", strHomeTeam: "SC Delhi" }, STADIUMS)?.slug, "jln-stadium-delhi");
  assert.equal(matchStadium({ strVenue: "Jawaharlal Nehru Stadium", strHomeTeam: "Chennaiyin" }, STADIUMS)?.slug, "jln-stadium-chennai");
  assert.equal(matchStadium({ strVenue: "Kalinga Stadium", strHomeTeam: "Odisha" }, STADIUMS)?.slug, "kalinga-stadium");
  assert.equal(matchStadium({ strVenue: "Arjuna Bhogeswar Baruah Sports Complex", strHomeTeam: "Inter Kashi" }, STADIUMS)?.slug, "indira-gandhi-athletic-stadium");
  assert.equal(matchStadium({ strVenue: "Fatorda Stadium", strHomeTeam: "Churchill Brothers" }, STADIUMS)?.slug, "fatorda-stadium");
  assert.equal(matchStadium({ strVenue: "Somewhere Unknown Ground", strHomeTeam: "Nobody" }, STADIUMS), null);
  assert.equal(matchStadium({ strVenue: "", strHomeTeam: "Kerala Blasters" }, STADIUMS)?.slug, "jln-stadium-kochi");
  assert.equal(kickoff({ strTimestamp: "2026-12-20T14:00:00", dateEvent: "2026-12-20", strTime: "14:00:00" })?.toISOString(), "2026-12-20T14:00:00.000Z");
  assert.equal(kickoff({ strTimestamp: null, dateEvent: "", strTime: null }), null);
});

test("TMDB film: Indian certificate, languages, poster, unknown runtime", () => {
  const f = toFilm(
    { id: 123, title: "Vrushakarma", original_language: "te", release_date: "2026-12-04", popularity: 50, vote_average: 7.6, vote_count: 120, overview: "x", poster_path: "/p.jpg", backdrop_path: null, genre_ids: [28, 18] },
    { runtime: null, tagline: "", spoken_languages: [{ iso_639_1: "te" }, { iso_639_1: "hi" }], release_dates: { results: [{ iso_3166_1: "IN", release_dates: [{ certification: "UA16+", release_date: "2026-12-04T00:00:00.000Z", type: 3 }] }] } },
  );
  assert.deepEqual([f.certificate, f.languages, f.genres, f.runtime, f.rating, f.slug], ["UA16+", ["Telugu", "Hindi"], ["Action", "Drama"], null, 76, "vrushakarma-123"]);
  assert.equal(f.poster, "https://image.tmdb.org/t/p/w500/p.jpg");
  assert.equal(certificate("UA 7+"), "UA");
  assert.equal(certificate(undefined), "UA");
  assert.equal(slugify("Maatrubhumi: May War Rest in Peace"), "maatrubhumi-may-war-rest-in-peace");
});
