/** Midpoint of the American Heart Association's 100–120 adult compression rate. */
export const TARGET_BPM = 110;
export const RATE_MIN = 100;
export const RATE_MAX = 120;
export const LOCKED_MIN = 108;
export const LOCKED_MAX = 112;

/** How many recent inter-tap intervals feed the live rate. */
export const RATE_WINDOW = 5;

/** Ignore taps faster than this as accidental doubles (ms). */
export const MIN_TAP_GAP_MS = 250;

/** Drop intervals that imply a physically implausible rate. */
export const MIN_INTERVAL_MS = 300;
export const MAX_INTERVAL_MS = 1200;

export function intervalMs(bpm = TARGET_BPM) {
  if (!Number.isFinite(bpm) || bpm <= 0) {
    throw new Error("bpm must be a positive number");
  }
  return 60000 / bpm;
}

/**
 * Beats per minute from an array of intervals in milliseconds.
 * @param {number[]} intervals
 */
export function rateFromIntervals(intervals) {
  const usable = intervals.filter(
    (ms) => Number.isFinite(ms) && ms >= MIN_INTERVAL_MS && ms <= MAX_INTERVAL_MS,
  );
  if (!usable.length) return null;
  const mean = usable.reduce((sum, ms) => sum + ms, 0) / usable.length;
  return 60000 / mean;
}

/**
 * @param {number|null} bpm
 * @returns {"none"|"slow"|"in-range"|"locked"|"fast"}
 */
export function classifyRate(bpm) {
  if (!Number.isFinite(bpm)) return "none";
  if (bpm >= LOCKED_MIN && bpm <= LOCKED_MAX) return "locked";
  if (bpm >= RATE_MIN && bpm <= RATE_MAX) return "in-range";
  if (bpm < RATE_MIN) return "slow";
  return "fast";
}

export function statusLabel(status) {
  switch (status) {
    case "locked":
      return "Locked in";
    case "in-range":
      return "On pace";
    case "slow":
      return "A little faster";
    case "fast":
      return "A little slower";
    default:
      return "Start pushing";
  }
}

/**
 * Timing feedback from a list of tap timestamps (ms, monotonic).
 * This measures rhythm only — it cannot judge depth or recoil.
 * @param {number[]} timestamps
 * @param {number} [now]
 */
export function analyzeTaps(timestamps, now = timestamps[timestamps.length - 1]) {
  const taps = timestamps.filter((t) => Number.isFinite(t)).sort((a, b) => a - b);
  const intervals = [];
  for (let i = 1; i < taps.length; i += 1) {
    const gap = taps[i] - taps[i - 1];
    if (gap >= MIN_INTERVAL_MS && gap <= MAX_INTERVAL_MS) intervals.push(gap);
  }
  const recent = intervals.slice(-RATE_WINDOW);
  const bpm = rateFromIntervals(recent);
  const status = classifyRate(bpm);
  const inRange = intervals.filter((ms) => {
    const rate = 60000 / ms;
    return rate >= RATE_MIN && rate <= RATE_MAX;
  }).length;
  const inRangeRatio = intervals.length ? inRange / intervals.length : 0;
  const elapsed = taps.length ? now - taps[0] : 0;
  return {
    count: taps.length,
    intervals: intervals.length,
    bpm,
    status,
    label: statusLabel(status),
    inRangeRatio,
    elapsed,
  };
}

/**
 * Accept a candidate tap if it is far enough from the previous one.
 * @param {number[]} timestamps
 * @param {number} time
 */
export function acceptTap(timestamps, time) {
  const last = timestamps[timestamps.length - 1];
  if (last !== undefined && time - last < MIN_TAP_GAP_MS) return timestamps;
  return timestamps.concat(time);
}

/**
 * Shared 110-BPM clock. Uses an explicit nowFn so tests do not need Web Audio.
 */
export class BeatClock {
  /**
   * @param {{bpm?: number, nowFn?: () => number}} [opts]
   */
  constructor(opts = {}) {
    this.bpm = opts.bpm ?? TARGET_BPM;
    this.nowFn = opts.nowFn ?? (() => performance.now());
    this.startedAt = null;
    this.running = false;
  }

  get period() {
    return intervalMs(this.bpm);
  }

  start(at = this.nowFn()) {
    this.startedAt = at;
    this.running = true;
  }

  stop() {
    this.running = false;
  }

  /**
   * Phase in [0, 1) through the current beat.
   * @param {number} [now]
   */
  phase(now = this.nowFn()) {
    if (!this.running || this.startedAt === null) return 0;
    const elapsed = Math.max(0, now - this.startedAt);
    return (elapsed % this.period) / this.period;
  }

  /**
   * 1 at the beat, easing toward 0 — a pulse envelope for drawing and clicks.
   * @param {number} [now]
   */
  pulse(now = this.nowFn()) {
    const p = this.phase(now);
    return Math.max(0, 1 - p / 0.28);
  }

  /**
   * Integer beat index since start, and whether a new beat has crossed since lastIndex.
   * @param {number} now
   * @param {number} lastIndex
   */
  beatIndex(now = this.nowFn()) {
    if (!this.running || this.startedAt === null) return 0;
    return Math.floor(Math.max(0, now - this.startedAt) / this.period);
  }
}
