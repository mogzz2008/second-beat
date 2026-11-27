import { TARGET_BPM } from "./beat.js";

const TAU = Math.PI * 2;

/**
 * A 60fps pulse field. Particles drift and a chest-ring blooms on each beat.
 * When prefers-reduced-motion is set, the field holds a still glow.
 */
export function createPulse(canvas, clock, opts = {}) {
  const reduced =
    opts.reduced ??
    (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  const particles = [];
  const count = reduced ? 24 : 140;
  let width = 0;
  let height = 0;
  let raf = 0;
  let running = false;
  let energy = 0.35;
  let status = "none";

  const seed = () => {
    particles.length = 0;
    for (let i = 0; i < count; i += 1) {
      particles.push({
        a: Math.random() * TAU,
        r: 0.08 + Math.random() * 0.55,
        s: 0.15 + Math.random() * 0.6,
        w: 0.6 + Math.random() * 1.8,
        z: 0.4 + Math.random() * 1.2,
      });
    }
  };

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, Math.round(rect.width));
    height = Math.max(1, Math.round(rect.height));
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const colorFor = () => {
    if (status === "locked") return { r: 110, g: 224, b: 196 };
    if (status === "in-range") return { r: 244, g: 197, b: 109 };
    if (status === "fast" || status === "slow") return { r: 255, g: 138, b: 91 };
    return { r: 255, g: 61, b: 90 };
  };

  const draw = (now) => {
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, width, height);
    const cx = width * 0.5;
    const cy = height * 0.52;
    const base = Math.min(width, height);
    const pulse = reduced ? 0.2 : clock.pulse(now);
    const phase = reduced ? 0 : clock.phase(now);
    const col = colorFor();
    const glow = 0.45 + energy * 0.4 + pulse * 0.35;

    const bg = ctx.createRadialGradient(cx, cy, base * 0.05, cx, cy * 0.2, base * 0.9);
    bg.addColorStop(0, `rgba(${col.r},${col.g},${col.b},${0.16 * glow})`);
    bg.addColorStop(0.42, "rgba(20, 8, 12, 0.2)");
    bg.addColorStop(1, "rgba(8, 5, 7, 0)");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const ringR = base * (0.16 + pulse * 0.03);
    ctx.beginPath();
    ctx.arc(cx, cy, ringR * 2.15, 0, TAU);
    ctx.strokeStyle = `rgba(${col.r},${col.g},${col.b},${0.12 + pulse * 0.18})`;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, ringR, 0, TAU);
    ctx.strokeStyle = `rgba(${col.r},${col.g},${col.b},${0.55 + pulse * 0.4})`;
    ctx.lineWidth = 3 + pulse * 4;
    ctx.stroke();

    // Sternum target
    ctx.beginPath();
    ctx.arc(cx, cy, 10 + pulse * 8, 0, TAU);
    ctx.fillStyle = `rgba(255, 246, 234, ${0.7 + pulse * 0.3})`;
    ctx.fill();

    for (const p of particles) {
      const drift = reduced ? p.a : p.a + now * 0.00008 * p.s + phase * 0.15 * p.s;
      const rad = base * (0.18 + p.r * 0.55 + pulse * 0.02 * p.z);
      const x = cx + Math.cos(drift) * rad * 1.15;
      const y = cy + Math.sin(drift) * rad * 0.82;
      const alpha = 0.12 + p.z * 0.18 + pulse * 0.12;
      ctx.beginPath();
      ctx.arc(x, y, p.w, 0, TAU);
      ctx.fillStyle = `rgba(${col.r},${col.g},${col.b},${alpha})`;
      ctx.fill();
    }

    // A quiet ECG-like arc, original (not a diagnostic tracing).
    ctx.beginPath();
    const span = Math.min(width * 0.72, base * 1.15);
    const left = cx - span / 2;
    const steps = 120;
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const x = left + t * span;
      const beat = (t * 3.2 + (reduced ? 0.15 : phase)) % 1;
      let y = cy + Math.sin(t * 12 + now * 0.0004) * 4;
      if (beat > 0.42 && beat < 0.5) {
        const u = (beat - 0.42) / 0.08;
        const spike = u < 0.35 ? u / 0.35 : u < 0.5 ? 1 - (u - 0.35) / 0.15 : -(1 - u) * 0.35;
        y -= spike * 36 * (0.55 + energy);
      }
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = `rgba(${col.r},${col.g},${col.b},${0.35 + pulse * 0.25})`;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  };

  const frame = (now) => {
    draw(now);
    if (running) raf = requestAnimationFrame(frame);
  };

  seed();

  return {
    resize,
    setEnergy(value) {
      energy = value;
    },
    setStatus(value) {
      status = value;
    },
    start() {
      if (running) return;
      running = true;
      resize();
      raf = requestAnimationFrame(frame);
    },
    stop() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
    },
    bpm: TARGET_BPM,
  };
}
