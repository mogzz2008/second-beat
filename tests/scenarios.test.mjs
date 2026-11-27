import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { resolveScenarios } from "../public/js/scenarios.js";
import { haversineMeters } from "../public/js/geo.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sites = JSON.parse(readFileSync(join(root, "public/data/aeds.json"), "utf8"));
const zips = JSON.parse(readFileSync(join(root, "public/data/zips.json"), "utf8"));

test("every practice scene resolves to official coordinates", () => {
  const scenes = resolveScenarios(sites, zips);
  assert.equal(scenes.length, 4);
  for (const scene of scenes) {
    assert.ok(Number.isFinite(scene.lat) && Number.isFinite(scene.lon), scene.id);
    assert.ok(scene.originLabel);
  }
});

test("Queens Center scene sits on the official Macy's cabinet", () => {
  const scenes = resolveScenarios(sites, zips);
  const mall = scenes.find((s) => s.id === "queens-center");
  const macys = sites.find((s) => s.name.includes("Queens Center") && s.address.includes("90-01"));
  assert.equal(mall.lat, 40.73395591);
  assert.equal(mall.lon, -73.87197372);
  assert.ok(haversineMeters(mall, macys) < 1);
});

test("school scene uses the official I.S. 5 inventory pin", () => {
  const scenes = resolveScenarios(sites, zips);
  const school = scenes.find((s) => s.id === "is5");
  const site = sites.find((s) => s.name === "I.S. 5 - The Walter Crowley Intermediate School");
  assert.equal(school.lat, site.lat);
  assert.equal(school.lon, site.lon);
  assert.ok(school.originLabel.includes("official inventory"));
});

test("home scene uses the Census ZIP centroid, not a private address", () => {
  const scenes = resolveScenarios(sites, zips);
  const home = scenes.find((s) => s.id === "home-elmhurst");
  const zip = zips.find((z) => z.zip === "11373");
  assert.equal(home.lat, zip.lat);
  assert.equal(home.lon, zip.lon);
  assert.ok(home.originLabel.toLowerCase().includes("census"));
  assert.equal(home.homeHint, true);
});
