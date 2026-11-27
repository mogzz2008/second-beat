import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  siteMatches,
  searchSites,
  originFromQuery,
  formatFloors,
  cabinetLabel,
  isZipQuery,
  directionsUrl,
} from "../public/js/aed.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sites = JSON.parse(readFileSync(join(root, "public/data/aeds.json"), "utf8"));
const zips = JSON.parse(readFileSync(join(root, "public/data/zips.json"), "utf8"));

const macys = sites.find((s) => s.name.includes("Queens Center") && s.address.toLowerCase().includes("90-01"));
const hall = sites.find((s) => s.name === "Lost Battalion Hall");

test("official Queens Center and Lost Battalion Hall cabinets are present", () => {
  assert.ok(macys, "Macy's Queens Center missing");
  assert.equal(macys.zip, "11373");
  assert.ok(macys.count >= 2);
  assert.ok(hall, "Lost Battalion Hall missing");
  assert.equal(hall.zip, "11374");
  assert.match(hall.type, /park|recreation/i);
});

test("ZIP and name queries match the right sites", () => {
  assert.equal(isZipQuery("11373"), true);
  assert.equal(isZipQuery("Elmhurst"), false);
  assert.equal(siteMatches("11373", macys), true);
  assert.equal(siteMatches("11374", macys), false);
  assert.equal(siteMatches("lost battalion", hall), true);
});

test("search from the Queens Center pin returns the official Macy's cabinet first", () => {
  const results = searchSites(sites, "", { lat: macys.lat, lon: macys.lon }, 5);
  assert.equal(results[0].site.name, macys.name);
  assert.ok(results[0].meters < 5);
});

test("originFromQuery resolves Elmhurst and ZIP 11373", () => {
  const byName = originFromQuery("Elmhurst", zips);
  const byZip = originFromQuery("11373", zips);
  assert.equal(byName.zip, "11373");
  assert.equal(byZip.zip, "11373");
  assert.ok(byName.label.includes("11373"));
});

test("floor and cabinet labels stay honest", () => {
  assert.equal(formatFloors([]), "Floor not recorded");
  assert.equal(formatFloors(["Main Entrance"]), "Main Entrance");
  assert.equal(formatFloors(["A", "B", "C", "D"]), "A; B +2 more");
  assert.equal(cabinetLabel(1), "1 registered cabinet");
  assert.equal(cabinetLabel(2), "2 registered cabinets");
});

test("directions URL uses official coordinates, not a guessed address", () => {
  const url = directionsUrl(macys);
  assert.ok(url.includes(String(macys.lat)));
  assert.ok(url.includes(String(macys.lon)));
});
