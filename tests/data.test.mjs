import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sites = JSON.parse(readFileSync(join(root, "public/data/aeds.json"), "utf8"));
const zips = JSON.parse(readFileSync(join(root, "public/data/zips.json"), "utf8"));
const boroughs = JSON.parse(readFileSync(join(root, "public/data/boroughs.json"), "utf8"));
const meta = JSON.parse(readFileSync(join(root, "public/data/meta.json"), "utf8"));
const csv = readFileSync(join(root, "data-raw/aeds.csv"), "utf8");

test("meta matches the official extract we retrieved", () => {
  assert.equal(meta.datasetId, "2er2-jqsx");
  assert.equal(meta.retrieved, "2026-11-27");
  assert.equal(meta.rowsUpdated, "2026-07-15");
  assert.equal(meta.publisher, "NYC Department of Health and Mental Hygiene (DOHMH)");
  assert.ok(meta.url.includes("2er2-jqsx"));
  assert.ok(meta.disclaimer.toLowerCase().includes("not a live"));
});

test("raw row count matches the CSV and the built site list", () => {
  const lines = csv.trim().split("\n").length - 1;
  assert.equal(meta.rawRows, lines);
  assert.equal(sites.length, meta.sites);
  assert.ok(sites.length > 3000);
  const cabinets = sites.reduce((sum, s) => sum + s.count, 0);
  assert.equal(cabinets, meta.cabinetTotal);
  assert.ok(meta.cabinetTotal >= sites.length);
});

test("every built site has a usable NYC coordinate and identity", () => {
  for (const site of sites) {
    assert.ok(site.name);
    assert.ok(site.address);
    assert.ok(site.lat > 40.4 && site.lat < 41.0, site.name);
    assert.ok(site.lon > -74.4 && site.lon < -73.6, site.name);
    assert.ok(site.count >= 1);
    assert.ok(Array.isArray(site.floors));
  }
});

test("borough map contains the five boroughs in simplified form", () => {
  const names = boroughs.features.map((f) => f.properties.name).sort();
  assert.deepEqual(names, ["Bronx", "Brooklyn", "Manhattan", "Queens", "Staten Island"]);
  const json = JSON.stringify(boroughs);
  assert.ok(json.length < 250_000, "borough map should stay light enough for GitHub Pages");
});

test("Elmhurst 11373 has a Census centroid and registered cabinets", () => {
  const zip = zips.find((z) => z.zip === "11373");
  assert.ok(zip);
  assert.ok(zip.names.includes("Elmhurst"));
  assert.ok(zip.sites >= 10);
  const inZip = sites.filter((s) => s.zip === "11373");
  assert.equal(inZip.length, zip.sites);
});
