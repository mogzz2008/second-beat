const STORAGE_KEY = "second-beat-mute";

function loadMute() {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch (_err) {
    return false;
  }
}

function saveMute(muted) {
  try {
    localStorage.setItem(STORAGE_KEY, muted ? "1" : "0");
  } catch (_err) {
    /* private mode */
  }
}

/**
 * Original synthesized cues. Nothing here is a commercial song or a branded AED voice.
 */
export class Soundbed {
  constructor() {
    this.muted = loadMute();
    this.ctx = null;
    this.master = null;
    this.ready = false;
    this.lastBeatAt = 0;
  }

  isMuted() {
    return this.muted;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    saveMute(this.muted);
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.85;
    return this.muted;
  }

  toggle() {
    return this.setMuted(!this.muted);
  }

  async unlock() {
    if (this.ready && this.ctx?.state === "running") return;
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.85;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      try {
        await this.ctx.resume();
      } catch (_err) {
        return;
      }
    }
    this.ready = this.ctx.state === "running";
  }

  now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  #gain(value, at = this.now()) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.connect(this.master);
    return { node: g, t: at, v: value };
  }

  #env(g, peak, attack, hold, release) {
    const t = g.t;
    g.node.gain.setValueAtTime(0.0001, t);
    g.node.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.node.gain.setValueAtTime(peak, t + attack + hold);
    g.node.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
    return attack + hold + release;
  }

  /** Soft body-thump on the official practice tempo. */
  thump(when = this.now()) {
    if (!this.ready || this.muted) return;
    const osc = this.ctx.createOscillator();
    const click = this.ctx.createOscillator();
    const g1 = this.#gain(1, when);
    const g2 = this.#gain(1, when);
    osc.type = "sine";
    osc.frequency.setValueAtTime(64, when);
    osc.frequency.exponentialRampToValueAtTime(38, when + 0.12);
    this.#env(g1, 0.55, 0.004, 0.03, 0.16);
    osc.connect(g1.node);
    click.type = "triangle";
    click.frequency.setValueAtTime(180, when);
    click.frequency.exponentialRampToValueAtTime(90, when + 0.04);
    this.#env(g2, 0.16, 0.001, 0.01, 0.05);
    click.connect(g2.node);
    osc.start(when);
    osc.stop(when + 0.22);
    click.start(when);
    click.stop(when + 0.08);
    this.lastBeatAt = when;
  }

  /** A short cue when a practice tap lands in the 100–120 window. */
  tapGood() {
    if (!this.ready || this.muted) return;
    const t = this.now();
    const osc = this.ctx.createOscillator();
    const g = this.#gain(1, t);
    osc.type = "triangle";
    osc.frequency.setValueAtTime(392, t);
    osc.frequency.exponentialRampToValueAtTime(330, t + 0.07);
    this.#env(g, 0.11, 0.002, 0.02, 0.08);
    osc.connect(g.node);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  tapOff() {
    if (!this.ready || this.muted) return;
    const t = this.now();
    const osc = this.ctx.createOscillator();
    const g = this.#gain(1, t);
    osc.type = "sine";
    osc.frequency.setValueAtTime(196, t);
    this.#env(g, 0.07, 0.002, 0.02, 0.06);
    osc.connect(g.node);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  powerOn() {
    if (!this.ready || this.muted) return;
    const t = this.now();
    [523.25, 659.25].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.#gain(1, t + i * 0.09);
      osc.type = "sine";
      osc.frequency.value = freq;
      this.#env(g, 0.14, 0.01, 0.05, 0.12);
      osc.connect(g.node);
      osc.start(t + i * 0.09);
      osc.stop(t + i * 0.09 + 0.22);
    });
  }

  standClear() {
    if (!this.ready || this.muted) return;
    const t = this.now();
    const osc = this.ctx.createOscillator();
    const g = this.#gain(1, t);
    osc.type = "sine";
    osc.frequency.setValueAtTime(440, t);
    osc.frequency.linearRampToValueAtTime(660, t + 0.28);
    this.#env(g, 0.16, 0.02, 0.16, 0.14);
    osc.connect(g.node);
    osc.start(t);
    osc.stop(t + 0.4);
  }

  shock() {
    if (!this.ready || this.muted) return;
    const t = this.now();
    const osc = this.ctx.createOscillator();
    const g = this.#gain(1, t);
    osc.type = "square";
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(70, t + 0.18);
    this.#env(g, 0.12, 0.002, 0.04, 0.16);
    osc.connect(g.node);
    osc.start(t);
    osc.stop(t + 0.22);
  }
}
