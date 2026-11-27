import test from "node:test";
import assert from "node:assert/strict";
import {
  STEPS,
  PAD_TARGETS,
  createSession,
  canAdvance,
  applyAction,
  advance,
  hitPad,
  padsReady,
  compressionPracticeReady,
  goTo,
} from "../public/js/coach.js";

const scene = { id: "queens-center", title: "Lunch at Queens Center" };

test("a session cannot skip past a safe-scene or 911 check", () => {
  let session = createSession(scene);
  assert.equal(session.stepId, "scene");
  assert.equal(canAdvance(session), false);
  session = applyAction(session, "confirm-safe");
  assert.equal(canAdvance(session), true);
  session = advance(session);
  session = advance(session);
  assert.equal(session.stepId, "call");
  assert.equal(canAdvance(session), false);
  session = applyAction(session, "call-911");
  assert.equal(canAdvance(session), true);
});

test("AED shock requires power, both pads, and a clear", () => {
  let session = createSession(scene);
  session = goTo(session, "aed-shock");
  session = applyAction(session, "shock");
  assert.equal(session.shocked, false);
  session = applyAction(session, "power-aed");
  session = applyAction(session, "pad-right");
  session = applyAction(session, "pad-left");
  session = applyAction(session, "stand-clear");
  assert.equal(padsReady(session), true);
  session = applyAction(session, "shock");
  assert.equal(session.shocked, true);
});

test("pad hit-testing only accepts the upper-right and lower-left targets", () => {
  assert.equal(hitPad(PAD_TARGETS.right.cx, PAD_TARGETS.right.cy), "right");
  assert.equal(hitPad(PAD_TARGETS.left.cx, PAD_TARGETS.left.cy), "left");
  assert.equal(hitPad(0.5, 0.5), null);
});

test("applyAction rejects unknown actions", () => {
  const session = createSession(scene);
  assert.throws(() => applyAction(session, "dance"));
});

test("createSession requires a scenario", () => {
  assert.throws(() => createSession());
});

test("compression practice becomes ready after a short honest window", () => {
  assert.equal(compressionPracticeReady({ count: 3, inRangeRatio: 1, elapsed: 1000 }), false);
  assert.equal(compressionPracticeReady({ count: 8, inRangeRatio: 0.2, elapsed: 4000 }), true);
  assert.equal(compressionPracticeReady({ count: 20, inRangeRatio: 0.6, elapsed: 2000 }), true);
});

test("the coach walks every public step in order", () => {
  const ids = STEPS.map((s) => s.id);
  assert.deepEqual(ids, [
    "scene",
    "respond",
    "call",
    "compress",
    "aed-on",
    "aed-pads",
    "aed-clear",
    "aed-shock",
    "resume",
    "done",
  ]);
});
