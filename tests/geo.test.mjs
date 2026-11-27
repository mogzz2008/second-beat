import test from "node:test";
import assert from "node:assert/strict";
import {
  haversineMeters,
  formatDistance,
  nearestSites,
  walkMinutes,
  projectMercator,
  metersToMiles,
} from "../public/js/geo.js";

const macys = { lat: 40.73395591, lon: -73.87197372, name: "Macy's Queens Center" };
const hall = { lat: 40.73146237, lon: -73.86604309, name: "Lost Battalion Hall" };
const york = { lat: 40.6971817, lon: -73.78719168, name: "York Early College Academy" };

test("haversine distance between two official Queens cabinets is a short walk", () => {
  const meters = haversineMeters(macys, hall);
  assert.ok(meters > 400 && meters < 900, `unexpected distance ${meters}`);
  assert.ok(metersToMiles(meters) < 0.6);
});

test("formatDistance uses feet, then miles", () => {
  assert.equal(formatDistance(30), "98 ft");
  assert.equal(formatDistance(200), "656 ft");
  assert.equal(formatDistance(1609.344), "1.0 mi");
  assert.equal(formatDistance(-1), "—");
});

test("nearestSites orders by distance", () => {
  const ranked = nearestSites(macys, [york, hall, macys], 3);
  assert.equal(ranked[0].site.name, macys.name);
  assert.ok(ranked[0].meters < 1);
  assert.equal(ranked[1].site.name, hall.name);
  assert.equal(ranked[2].site.name, york.name);
});

test("walkMinutes is at least one minute and scales", () => {
  assert.equal(walkMinutes(20), 1);
  assert.ok(walkMinutes(800) >= 2);
});

test("mercator projection is finite and monotonic in longitude", () => {
  const a = projectMercator(40.73, -73.87);
  const b = projectMercator(40.73, -73.8);
  assert.ok(b.x > a.x);
  assert.ok(Number.isFinite(a.y));
});
