import test from "node:test";
import assert from "node:assert/strict";
import {
  TARGET_BPM,
  RATE_MIN,
  RATE_MAX,
  intervalMs,
  rateFromIntervals,
  classifyRate,
  statusLabel,
  analyzeTaps,
  acceptTap,
  BeatClock,
  MIN_TAP_GAP_MS,
} from "../public/js/beat.js";

test("target tempo sits in the official 100–120 window", () => {
  assert.equal(TARGET_BPM, 110);
  assert.ok(TARGET_BPM >= RATE_MIN && TARGET_BPM <= RATE_MAX);
  assert.equal(intervalMs(110), 60000 / 110);
});

test("intervalMs rejects non-positive tempos", () => {
  assert.throws(() => intervalMs(0));
  assert.throws(() => intervalMs(-12));
});

test("rateFromIntervals recovers a steady 110 BPM series", () => {
  const gap = intervalMs(110);
  const rate = rateFromIntervals([gap, gap, gap, gap, gap]);
  assert.ok(Math.abs(rate - 110) < 0.001);
});

test("classifyRate labels slow, in-range, locked, and fast", () => {
  assert.equal(classifyRate(null), "none");
  assert.equal(classifyRate(90), "slow");
  assert.equal(classifyRate(104), "in-range");
  assert.equal(classifyRate(110), "locked");
  assert.equal(classifyRate(128), "fast");
  assert.equal(statusLabel("locked"), "Locked in");
});

test("analyzeTaps reports an on-pace practice window", () => {
  const gap = intervalMs(110);
  const taps = Array.from({ length: 12 }, (_, i) => i * gap);
  const result = analyzeTaps(taps);
  assert.equal(result.count, 12);
  assert.ok(result.bpm > 109 && result.bpm < 111);
  assert.equal(result.status, "locked");
  assert.ok(result.inRangeRatio > 0.95);
});

test("acceptTap ignores accidental double-taps", () => {
  const once = acceptTap([], 1000);
  const twice = acceptTap(once, 1000 + MIN_TAP_GAP_MS - 10);
  assert.deepEqual(twice, once);
  const third = acceptTap(once, 1000 + MIN_TAP_GAP_MS + 10);
  assert.equal(third.length, 2);
});

test("BeatClock phase and pulse track a synthetic clock", () => {
  let now = 0;
  const clock = new BeatClock({ bpm: 120, nowFn: () => now });
  clock.start(0);
  now = 0;
  assert.equal(clock.phase(), 0);
  assert.ok(clock.pulse() > 0.9);
  now = intervalMs(120) / 2;
  assert.ok(Math.abs(clock.phase() - 0.5) < 1e-9);
  now = intervalMs(120) * 3;
  assert.equal(clock.beatIndex(), 3);
  clock.stop();
  assert.equal(clock.running, false);
});
