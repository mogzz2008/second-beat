import test from "node:test";
import assert from "node:assert/strict";
import { projectView, unprojectView, viewForBounds } from "../public/js/map.js";

test("project and unproject are inverses near Elmhurst", () => {
  const view = viewForBounds({ minLat: 40.7, maxLat: 40.76, minLon: -73.91, maxLon: -73.84 }, 800, 600, 0.1);
  const origin = { lat: 40.7365, lon: -73.882 };
  const p = projectView(origin.lat, origin.lon, view, 800, 600);
  const back = unprojectView(p.x, p.y, view, 800, 600);
  assert.ok(Math.abs(back.lat - origin.lat) < 1e-6);
  assert.ok(Math.abs(back.lon - origin.lon) < 1e-6);
  assert.ok(p.x > 0 && p.x < 800);
  assert.ok(p.y > 0 && p.y < 600);
});
