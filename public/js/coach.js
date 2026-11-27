/**
 * Practice-session state machine for adult / teen Hands-Only CPR plus a
 * generic AED walk-through. This is education, not a certification.
 */

export const TARGET_BPM = 110;

export const STEPS = [
  { id: "scene", title: "The scene", action: "Look around. Is it safe for you to help?" },
  { id: "respond", title: "Tap and shout", action: "Tap the shoulders and shout. If they do not respond, stay with them." },
  { id: "call", title: "Call 911", action: "Call 911, or send someone to call and to look for an AED." },
  { id: "compress", title: "Push hard and fast", action: "Center of the chest. 100 to 120 times a minute. Let the chest come back up." },
  { id: "aed-on", title: "Turn the AED on", action: "Open the case and press the power button. The device will talk you through the rest." },
  { id: "aed-pads", title: "Place the pads", action: "Bare the chest. One pad on the upper right, one on the lower left side." },
  { id: "aed-clear", title: "Stand clear", action: "No one touches the person while the AED analyzes, and no one touches them if it says to shock." },
  { id: "aed-shock", title: "Shock if advised", action: "If the AED tells you to shock, press the shock button, then go right back to compressions." },
  { id: "resume", title: "Keep going", action: "Resume compressions immediately. Stay on the beat until EMS takes over, or they start to move." },
  { id: "done", title: "EMS is here", action: "You kept blood moving. That is the job until trained help arrives." },
];

export const STEP_IDS = STEPS.map((s) => s.id);

/** Adult anterior pad targets in a 0–1 chest diagram space. */
export const PAD_TARGETS = {
  right: { id: "right", cx: 0.34, cy: 0.28, r: 0.13, label: "Upper right" },
  left: { id: "left", cx: 0.68, cy: 0.62, r: 0.13, label: "Lower left" },
};

export function stepIndex(id) {
  return STEP_IDS.indexOf(id);
}

export function stepById(id) {
  return STEPS.find((s) => s.id === id) ?? STEPS[0];
}

export function createSession(scenario) {
  if (!scenario || !scenario.id) throw new Error("scenario required");
  return {
    scenarioId: scenario.id,
    stepId: STEPS[0].id,
    safetyConfirmed: false,
    called911: false,
    sentForAed: false,
    aedPowered: false,
    pads: { right: false, left: false },
    stoodClear: false,
    shocked: false,
    startedAt: null,
    finished: false,
  };
}

export function padsReady(session) {
  return Boolean(session.pads?.right && session.pads?.left);
}

/**
 * Whether the session can leave the current step.
 * @param {ReturnType<typeof createSession>} session
 */
export function canAdvance(session) {
  switch (session.stepId) {
    case "scene":
      return session.safetyConfirmed;
    case "respond":
      return true;
    case "call":
      return session.called911;
    case "compress":
      return true;
    case "aed-on":
      return session.aedPowered;
    case "aed-pads":
      return padsReady(session);
    case "aed-clear":
      return session.stoodClear;
    case "aed-shock":
      return session.shocked;
    case "resume":
      return true;
    case "done":
      return false;
    default:
      return false;
  }
}

export function applyAction(session, action) {
  const next = { ...session, pads: { ...session.pads } };
  switch (action) {
    case "confirm-safe":
      next.safetyConfirmed = true;
      break;
    case "call-911":
      next.called911 = true;
      break;
    case "send-aed":
      next.sentForAed = true;
      break;
    case "power-aed":
      next.aedPowered = true;
      break;
    case "pad-right":
      next.pads.right = true;
      break;
    case "pad-left":
      next.pads.left = true;
      break;
    case "stand-clear":
      next.stoodClear = true;
      break;
    case "shock":
      if (next.stoodClear && padsReady(next) && next.aedPowered) next.shocked = true;
      break;
    default:
      throw new Error(`unknown action: ${action}`);
  }
  return next;
}

/**
 * Hit-test a point on the chest diagram (0–1 space) against pad targets.
 * @param {number} x
 * @param {number} y
 */
export function hitPad(x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const pad of Object.values(PAD_TARGETS)) {
    const dist = Math.hypot(x - pad.cx, y - pad.cy);
    if (dist <= pad.r && dist < bestDist) {
      best = pad.id;
      bestDist = dist;
    }
  }
  return best;
}

export function advance(session) {
  if (!canAdvance(session)) return session;
  const idx = stepIndex(session.stepId);
  if (idx < 0 || idx >= STEPS.length - 1) {
    return { ...session, pads: { ...session.pads }, finished: true, stepId: "done" };
  }
  const stepId = STEPS[idx + 1].id;
  const finished = stepId === "done";
  return { ...session, pads: { ...session.pads }, stepId, finished };
}

export function goTo(session, stepId) {
  if (!STEP_IDS.includes(stepId)) throw new Error(`unknown step: ${stepId}`);
  return { ...session, pads: { ...session.pads }, stepId, finished: stepId === "done" };
}

/**
 * Practice compressions are "enough to continue" after a short honest window.
 * Users can always skip after the first 8 taps so they are never trapped.
 * @param {{count:number, inRangeRatio:number, elapsed:number}} timing
 */
export function compressionPracticeReady(timing) {
  if (!timing) return false;
  if (timing.count >= 8 && timing.elapsed >= 4000) return true;
  if (timing.count >= 20 && timing.inRangeRatio >= 0.5) return true;
  return false;
}
