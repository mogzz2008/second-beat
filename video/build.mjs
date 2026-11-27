import puppeteer from "puppeteer-core";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdirSync, writeFileSync, existsSync, rmSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { scenes, VOICE, RATE } from "./scenes.mjs";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const PUBLIC = join(ROOT, "public");
const W = join(ROOT, "video", "work");
const FR = join(W, "frames");
const OUT = process.argv[2] || join(ROOT, "demo.mp4");
const TTS = "/workspace/tts-venv/bin/edge-tts";
const CHROME = "/usr/bin/google-chrome";
const LEAD = 0.4;
const GAP = 0.2;
const TAIL = 0.55;

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

function sh(cmd, args) {
  return execFileSync(cmd, args, { stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 }).toString().trim();
}

function dur(file) {
  return Number.parseFloat(sh("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]));
}

function startServer() {
  return new Promise((resolveServer) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url || "/", "http://127.0.0.1");
      let rel = decodeURIComponent(url.pathname);
      if (rel.endsWith("/")) rel += "index.html";
      const file = normalize(join(PUBLIC, rel));
      if (!file.startsWith(PUBLIC)) {
        res.writeHead(403);
        res.end();
        return;
      }
      try {
        res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream" });
        res.end(readFileSync(file));
      } catch (_err) {
        res.writeHead(404);
        res.end();
      }
    });
    server.listen(0, "127.0.0.1", () => {
      resolveServer({ server, base: `http://127.0.0.1:${server.address().port}/` });
    });
  });
}

mkdirSync(join(W, "a"), { recursive: true });
mkdirSync(join(W, "c"), { recursive: true });
rmSync(FR, { recursive: true, force: true });
mkdirSync(FR, { recursive: true });

for (const s of scenes) {
  let t = LEAD;
  const parts = [];
  for (const [i, seg] of s.segs.entries()) {
    const hash = createHash("sha1").update(`${VOICE}${RATE}${seg.text}`).digest("hex").slice(0, 10);
    const mp3 = join(W, "a", `${s.id}-${i}-${hash}.mp3`);
    if (!existsSync(mp3)) sh(TTS, ["--voice", VOICE, `--rate=${RATE}`, "--text", seg.text, "--write-media", mp3]);
    seg.mp3 = mp3;
    seg.d = dur(mp3);
    seg.at = t;
    parts.push(seg);
    t += seg.d + GAP;
  }
  s.total = Number((t - GAP + TAIL).toFixed(3));
  if (s.id === "end") s.total += 1.7;
  if (s.extra) s.total = Number((s.total + s.extra).toFixed(3));
  const inputs = parts.flatMap((p) => ["-i", p.mp3]);
  const filt =
    parts
      .map((p, i) => `[${i}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${Math.round(p.at * 1000)}|${Math.round(p.at * 1000)}[a${i}]`)
      .join(";") +
    `;${parts.map((_, i) => `[a${i}]`).join("")}amix=inputs=${parts.length}:normalize=0,apad,atrim=0:${s.total}[out]`;
  s.wav = join(W, "a", `${s.id}.wav`);
  sh("ffmpeg", ["-y", "-loglevel", "error", ...inputs, "-filter_complex", filt, "-map", "[out]", "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", s.wav]);
}

const beatPeriod = 60 / 110;
const beatDur = Math.max(...scenes.filter((s) => s.id === "tempo" || s.id === "coach").map((s) => s.total), 8);
const kick = join(W, "a", "kick.wav");
const bed = join(W, "a", "bed110.wav");
sh("ffmpeg", [
  "-y", "-loglevel", "error",
  "-f", "lavfi",
  "-i", "sine=frequency=56:duration=0.16",
  "-af", "afade=t=in:st=0:d=0.004,afade=t=out:st=0.03:d=0.13,volume=1.4",
  "-ar", "48000", "-ac", "2", kick,
]);
sh("ffmpeg", [
  "-y", "-loglevel", "error",
  "-stream_loop", "-1", "-i", kick,
  "-af", `apad=pad_dur=${beatPeriod - 0.16},atrim=0:${beatPeriod},aloop=loop=${Math.ceil(beatDur / beatPeriod) + 2}:size=${Math.round(48000 * beatPeriod)}`,
  "-t", String(beatDur + 1),
  "-ar", "48000", "-ac", "2", bed,
]);
for (const s of scenes) {
  if (s.id !== "tempo" && s.id !== "coach") continue;
  const mixed = join(W, "a", `${s.id}-bed.wav`);
  sh("ffmpeg", [
    "-y", "-loglevel", "error",
    "-i", s.wav,
    "-i", bed,
    "-filter_complex", `[1:a]volume=0.22,atrim=0:${s.total},apad=pad_dur=${s.total}[b];[0:a][b]amix=inputs=2:duration=first:normalize=0,atrim=0:${s.total}`,
    "-ar", "48000", "-ac", "2", mixed,
  ]);
  s.wav = mixed;
}

const total = scenes.reduce((a, s) => a + s.total, 0);
console.log(scenes.map((s) => `${s.id}:${s.total.toFixed(1)}s`).join("  "), `TOTAL ${total.toFixed(1)}s`);
if (process.env.ONLY_AUDIO) process.exit(0);

const { server, base } = await startServer();
const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--no-sandbox", "--force-color-profile=srgb", "--hide-scrollbars", "--disable-dev-shm-usage"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
await page.goto(base, { waitUntil: "networkidle0", timeout: 30000 });
await page.waitForSelector("#home-bpm");
await page.waitForFunction("window.__secondBeat && document.fonts && document.fonts.status === 'loaded'");
await page.evaluate("document.fonts && document.fonts.ready");
await page.evaluate(() => {
  document.documentElement.style.scrollBehavior = "auto";
});

await page.addStyleTag({
  content: `#vc{position:fixed;left:0;top:0;width:26px;height:26px;z-index:9999;pointer-events:none;transform:translate(-100px,-100px);transition:none}
#vc svg{filter:drop-shadow(0 3px 6px rgba(0,0,0,.65))} #vc.down svg{transform:scale(.82);transform-origin:4px 4px;transition:transform .08s}
.vc-ring{position:fixed;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;border:3px solid #fff6ea;z-index:9998;pointer-events:none;animation:vcr .5s ease-out forwards}
@keyframes vcr{from{transform:scale(.3);opacity:.9}to{transform:scale(1.4);opacity:0}}
#endcard{position:fixed;inset:0;z-index:9000;display:grid;place-items:center;background:#0b0709;text-align:center;color:#f6efe8}
#endcard .inner{padding:2rem}
#endcard h1{font:400 92px/0.95 "Instrument Serif", Georgia, serif;letter-spacing:-.03em;margin:0;color:#f6efe8}
#endcard h1 em{font-style:italic;color:#ff6b7d}
#endcard p{font:400 24px/1.35 "Instrument Serif", Georgia, serif;color:#c9b8b0;margin:18px auto 0;max-width:22ch}
#endcard small{display:block;margin-top:26px;font:600 12px Sora, sans-serif;color:#f4c56d;letter-spacing:.16em;text-transform:uppercase}`,
});
await page.evaluate(() => {
  const c = document.createElement("div");
  c.id = "vc";
  c.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M3 2l7 19 2.6-7.6L20 11z" fill="#fff6ea" stroke="#0b0709" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  document.body.appendChild(c);
  addEventListener("mousemove", (e) => {
    c.style.transform = `translate(${e.clientX - 3}px,${e.clientY - 2}px)`;
  }, { capture: true });
  addEventListener("mousedown", (e) => {
    c.classList.add("down");
    const r = document.createElement("div");
    r.className = "vc-ring";
    r.style.left = `${e.clientX}px`;
    r.style.top = `${e.clientY}px`;
    document.body.appendChild(r);
    setTimeout(() => r.remove(), 600);
  }, { capture: true });
  addEventListener("mouseup", () => c.classList.remove("down"), { capture: true });
});

let mouse = { x: 980, y: 420 };
await page.mouse.move(mouse.x, mouse.y);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const center = async (sel) => page.$eval(sel, (n) => {
  const r = n.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
const glide = async (x, y, ms = 520) => {
  const steps = Math.max(8, Math.round(ms / 16));
  const from = { ...mouse };
  for (let i = 1; i <= steps; i += 1) {
    const k = i / steps;
    const e = k < 0.5 ? 4 * k * k * k : 1 - ((-2 * k + 2) ** 3) / 2;
    await page.mouse.move(from.x + (x - from.x) * e, from.y + (y - from.y) * e);
    await sleep(ms / steps);
  }
  mouse = { x, y };
};

const h = {
  sleep,
  eval: (fn) => (typeof fn === "string" ? page.evaluate(fn) : page.evaluate(fn)),
  scrollTop: () => page.evaluate("window.scrollTo(0,0)"),
  clickIf: async (sel) => {
    const exists = await page.$(sel);
    if (exists) await h.click(sel);
  },
  hover: async (sel) => {
    const c = await center(sel);
    await glide(c.x + 8, c.y + 3);
  },
  click: async (sel) => {
    await page.waitForSelector(sel, { visible: true, timeout: 8000 });
    await page.$eval(sel, (el) => el.scrollIntoView({ block: "center", inline: "center" }));
    await sleep(80);
    let c = await center(sel);
    await glide(c.x, c.y);
    c = await center(sel);
    if (Math.hypot(c.x - mouse.x, c.y - mouse.y) > 4) await glide(c.x, c.y, 160);
    await page.mouse.down();
    await sleep(70);
    await page.mouse.up();
  },
  tapBeat: async (sel, count) => {
    await page.waitForSelector(sel, { visible: true, timeout: 8000 });
    await page.$eval(sel, (el) => el.scrollIntoView({ block: "center" }));
    const c = await center(sel);
    await glide(c.x, c.y, 360);
    const period = 60000 / 110;
    const which = sel.includes("coach") ? "coach" : "home";
    for (let i = 0; i < count; i += 1) {
      const p = await center(sel);
      await page.mouse.move(p.x, p.y);
      await page.evaluate((w) => {
        const api = window.__secondBeat;
        if (!api) throw new Error("Second Beat hook is not ready");
        if (w === "coach") api.tapCoach();
        else api.tapHome();
      }, which);
      await sleep(period);
    }
  },
  title: () => page.$eval("#coach-title", (el) => el.textContent || ""),
  goToStep: async (text) => {
    const started = Date.now();
    while (Date.now() - started < 16000) {
      const info = await page.evaluate((want) => {
        const api = window.__secondBeat;
        const title = document.querySelector("#coach-title")?.textContent || "";
        if (title.includes(want)) return { title, done: true };
        if (!api) return { title, done: false, missing: true };
        if (!api.nextDisabled()) {
          api.advance();
          return { title, advanced: true, done: false };
        }
        if ((title.includes("Push hard") || title.includes("Keep going")) && api.tapCoach) {
          api.tapCoach();
          return { title, tapped: true, taps: api.getTaps("coach"), done: false };
        }
        return { title, disabled: true, done: false };
      }, text);
      if (info.missing) throw new Error("Second Beat hook is not ready");
      if (info.done) return;
      await sleep(info.tapped ? 545 : 280);
    }
    const cur = await page.evaluate(() => window.__secondBeat?.title() || document.querySelector("#coach-title")?.textContent || "");
    throw new Error(`never reached "${text}", still at "${cur}"`);
  },
  endCard: () => page.evaluate(() => {
    const vc = document.getElementById("vc");
    if (vc) vc.style.display = "none";
    const d = document.createElement("div");
    d.id = "endcard";
    d.innerHTML = '<div class="inner"><h1>Second <em>Beat</em></h1><p>When their heart stops, yours keeps the time.</p><small>Practice only · Call 911 in a real emergency · GenHacks 2026</small></div>';
    document.body.appendChild(d);
  }),
};

const cdp = await page.createCDPSession();
const frames = [];
let pending = Promise.resolve();
cdp.on("Page.screencastFrame", (f) => {
  const n = frames.length;
  const file = join(FR, `${String(n).padStart(6, "0")}.jpg`);
  frames.push({ ts: f.metadata.timestamp, file });
  writeFileSync(file, Buffer.from(f.data, "base64"));
  pending = cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
});
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1280, maxHeight: 720, everyNthFrame: 1 });
await sleep(400);

for (const s of scenes) {
  await page.evaluate("window.getSelection()?.removeAllRanges(); document.activeElement?.blur(); window.scrollTo(0,0);");
  s.start = Date.now() / 1000;
  let chain = Promise.resolve();
  const timers = s.segs.map((seg) => {
    chain = Promise.all([sleep(seg.at * 1000), chain]).then(() => seg.act(h)).catch((e) => errors.push(`${s.id}: ${e.message}`));
    return chain;
  });
  await sleep(s.total * 1000);
  await Promise.all(timers);
  console.log(`recorded ${s.id} (${s.total.toFixed(1)}s), frames so far ${frames.length}`);
}
const endTs = Date.now() / 1000;
await sleep(300);
await cdp.send("Page.stopScreencast");
await pending;
await browser.close();
server.close();
if (errors.length) {
  console.error("ERRORS during recording:", errors);
  process.exit(1);
}
console.log(`captured ${frames.length} frames over ${(endTs - scenes[0].start).toFixed(1)}s`);

const clips = [];
for (const s of scenes) {
  const a = s.start;
  const b = s.start + s.total;
  let idx = frames.findIndex((f) => f.ts > a);
  if (idx < 0) idx = frames.length - 1;
  const first = Math.max(0, idx - 1);
  const list = [];
  let t = a;
  for (let i = first; i < frames.length && t < b; i += 1) {
    const nextTs = i + 1 < frames.length ? Math.min(frames[i + 1].ts, b) : b;
    const d = nextTs - t;
    if (d <= 0) continue;
    list.push(`file '${frames[i].file}'\nduration ${d.toFixed(5)}`);
    t = nextTs;
  }
  const hold = list.length ? list[list.length - 1].split("\n")[0].replace("file ", "").replace(/'/g, "") : frames[Math.max(0, frames.length - 1)].file;
  list.push(`file '${hold}'`);
  const lf = join(W, "c", `${s.id}.txt`);
  writeFileSync(lf, list.join("\n"));
  const clip = join(W, "c", `${s.id}.mp4`);
  const fade = s.id === "hook" ? ",fade=t=in:st=0:d=0.35" : "";
  const vf = `fps=30,scale=1280:720:flags=lanczos:in_range=pc:out_range=tv,setsar=1,tpad=stop_mode=clone:stop_duration=2,format=yuv420p${fade}`;
  sh("ffmpeg", [
    "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lf, "-i", s.wav,
    "-vf", vf, "-t", s.total.toFixed(3),
    "-map", "0:v", "-map", "1:a",
    "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-r", "30", "-pix_fmt", "yuv420p", "-color_range", "tv", "-g", "60",
    "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", clip,
  ]);
  clips.push(clip);
  console.log(`clip ${s.id}: ${dur(clip).toFixed(2)}s`);
}

const inputs = clips.flatMap((c) => ["-i", c]);
const fc = `${clips.map((_, i) => `[${i}:v:0][${i}:a:0]`).join("")}concat=n=${clips.length}:v=1:a=1[v0][a0];[v0]format=yuv420p[v];[a0]loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[a]`;
sh("ffmpeg", [
  "-y", "-loglevel", "error", ...inputs, "-filter_complex", fc, "-map", "[v]", "-map", "[a]",
  "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-r", "30", "-pix_fmt", "yuv420p", "-color_range", "tv", "-g", "60", "-profile:v", "high",
  "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", "-movflags", "+faststart", OUT,
]);
console.log(`done ${OUT} ${dur(OUT).toFixed(2)}s`);
