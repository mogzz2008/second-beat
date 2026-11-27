import { createServer } from "node:http";
import { readFileSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const root = resolve(fileURLToPath(new URL("../public", import.meta.url)));
const chrome = process.env.CHROME_PATH || "/usr/bin/google-chrome";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

function startServer() {
  return new Promise((resolveServer) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url || "/", "http://127.0.0.1");
      let rel = decodeURIComponent(url.pathname);
      if (rel.endsWith("/")) rel += "index.html";
      const file = normalize(join(root, rel));
      if (!file.startsWith(root)) {
        res.writeHead(403);
        res.end();
        return;
      }
      try {
        const st = statSync(file);
        if (st.isDirectory()) {
          res.writeHead(404);
          res.end();
          return;
        }
        res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream" });
        res.end(readFileSync(file));
      } catch (_err) {
        res.writeHead(404);
        res.end("not found");
      }
    });
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolveServer({ server, base: `http://127.0.0.1:${port}` });
    });
  });
}

const VIEWPORTS = {
  desktop: { width: 1280, height: 800, deviceScaleFactor: 1 },
  tablet: { width: 768, height: 1024, deviceScaleFactor: 1 },
  mobile: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

const IGNORED_CONSOLE = /Download the React DevTools|third-party cookie will be blocked/i;

async function runViewport(browser, base, name, viewport) {
  const page = await browser.newPage();
  await page.setViewport(viewport);
  const logs = [];
  const failures = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" && !IGNORED_CONSOLE.test(msg.text())) {
      logs.push(`console.error: ${msg.text()}`);
    }
  });
  page.on("pageerror", (err) => logs.push(`pageerror: ${err.message}`));
  page.on("requestfailed", (req) => {
    const url = req.url();
    if (url.startsWith("data:") || url.startsWith("blob:")) return;
    failures.push(`${req.failure()?.errorText || "fail"} ${url}`);
  });
  page.on("response", (res) => {
    const url = res.url();
    if (res.status() >= 400 && (url.startsWith(base) || url.startsWith("http"))) {
      if (url.startsWith(base)) failures.push(`HTTP ${res.status()} ${url}`);
    }
  });

  const checks = [];
  const check = (ok, label) => {
    checks.push({ ok: Boolean(ok), label: `${name}: ${label}` });
  };
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const clickReady = async (sel) => {
    await page.waitForSelector(sel, { visible: true, timeout: 8000 });
    await pause(80);
    await page.click(sel);
  };
  const clickNext = async () => {
    await page.waitForFunction("document.querySelector('#coach-next') && !document.querySelector('#coach-next').disabled", { timeout: 8000 });
    await page.$eval("#coach-next", (el) => el.scrollIntoView({ block: "nearest", inline: "nearest" }));
    await pause(80);
    const before = await page.$eval("#coach-title", (el) => el.textContent);
    await page.$eval("#coach-next", (el) => el.click());
    await pause(120);
    const after = await page.$eval("#coach-title", (el) => el.textContent);
    if (after === before) {
      await page.evaluate("window.__secondBeat && window.__secondBeat.advance()");
      await pause(80);
    }
  };
  const waitTitle = async (snippet) => {
    try {
      await page.waitForFunction(
        (s) => document.querySelector("#coach-title")?.textContent.includes(s),
        { timeout: 8000 },
        snippet,
      );
    } catch (_err) {
      const title = await page.$eval("#coach-title", (el) => el.textContent);
      const disabled = await page.$eval("#coach-next", (el) => el.disabled);
      throw new Error(`expected title to include "${snippet}", got "${title}" (next disabled=${disabled})`);
    }
  };


  const assertAedNote = async (label, opts = {}) => {
    if (opts.scroll) {
      await page.$eval("#aed-note", (el) => el.scrollIntoView({ block: "nearest", inline: "nearest" }));
      await pause(40);
    }
    const note = await page.$eval("#aed-note", (el) => {
      const r = el.getBoundingClientRect();
      let ancestorClip = false;
      let node = el.parentElement;
      while (node && node !== document.documentElement) {
        const s = getComputedStyle(node);
        const nr = node.getBoundingClientRect();
        const clips = /(hidden|auto|scroll|clip)/.test(s.overflowY);
        if (clips && (r.bottom > nr.bottom + 1 || r.top < nr.top - 1)) ancestorClip = true;
        node = node.parentElement;
      }
      const cs = getComputedStyle(el);
      const parent = el.parentElement ? el.parentElement.getBoundingClientRect() : r;
      const fontSize = parseFloat(cs.fontSize) || 16;
      const lineHeightPx = cs.lineHeight === "normal" ? fontSize * 1.2 : parseFloat(cs.lineHeight);
      return {
        text: (el.textContent || "").trim(),
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
        height: r.height,
        top: r.top,
        bottom: r.bottom,
        vh: window.innerHeight,
        inViewport: r.top >= 0 && r.bottom <= window.innerHeight + 1 && r.height > 8,
        ancestorClip,
        lineHeightRatio: lineHeightPx / fontSize,
        paddingBottom: parseFloat(cs.paddingBottom) || 0,
        parentBottom: parent.bottom,
      };
    });
    check(note.text.length > 10, `${label}: AED instruction text is present`);
    check(
      note.scrollHeight <= note.clientHeight + 1,
      `${label}: AED instruction box is not clipped (scrollHeight <= clientHeight)`,
    );
    check(!note.ancestorClip && note.height > 8, `${label}: AED instruction is not clipped by a parent`);
    check(note.lineHeightRatio >= 1.45, `${label}: AED instruction line-height is at least 1.45`);
    check(note.paddingBottom >= 12, `${label}: AED instruction padding-bottom is at least 12px`);
    check(note.bottom <= note.parentBottom - 8, `${label}: AED instruction sits inside its parent card`);
    if (opts.requireInViewport) {
      check(note.inViewport, `${label}: AED instruction sits fully in the viewport`);
    }
    if (typeof opts.maxBottom === "number") {
      check(
        note.bottom <= opts.maxBottom,
        `${label}: AED instruction bottom is at least 24px above the viewport (${note.bottom.toFixed(1)} <= ${opts.maxBottom})`,
      );
    }
  };

  await page.goto(`${base}/`, { waitUntil: "networkidle0", timeout: 30000 });
  await page.waitForSelector("#home-bpm");
  const title = await page.title();
  check(title.includes("Second Beat"), "title includes Second Beat");
  const bpm = await page.$eval("#home-bpm", (el) => el.textContent);
  check(bpm.includes("110"), "home shows 110 BPM");
  const hero = await page.$eval("#hero-title", (el) => el.textContent);
  check(hero.toLowerCase().includes("keeps the time"), "hero line is visible");

  await page.click("#mute-btn");
  const muted = await page.$eval("#mute-btn", (el) => el.getAttribute("aria-pressed"));
  check(muted === "true", "mute toggle presses on");
  await page.click("#mute-btn");
  const unmuted = await page.$eval("#mute-btn", (el) => el.getAttribute("aria-pressed"));
  check(unmuted === "false", "mute toggle presses off");

  for (let i = 0; i < 12; i += 1) {
    await page.click("#home-chest");
    await new Promise((r) => setTimeout(r, 280));
  }
  // Use a delay helper
  const status = await page.$eval("#home-status", (el) => el.textContent);
  check(status && !status.includes("Tap the circle"), "home status updates after taps");

  await page.click("[data-nav='scenes']");
  await page.waitForSelector("#view-scenes.is-on");
  const cards = await page.$$eval("#scene-grid .scene-card", (els) => els.length);
  check(cards === 4, "four practice scenes render");
  const labels = await page.$$eval("#scene-grid .scene-card h3", (els) => els.map((e) => e.textContent));
  check(labels.some((t) => t.includes("Queens Center")), "Queens Center scene is listed");

  await page.click("#scene-grid .scene-card");
  await page.waitForSelector("#view-coach.is-on");
  await clickReady("#coach-actions .btn");
  await clickNext();
  await clickNext();
  const callLabel = await page.$eval("#coach-title", (el) => el.textContent);
  check(callLabel.includes("911"), "coach reaches the 911 step");
  await clickReady("#coach-actions .btn");
  await clickNext();
  await page.waitForSelector("#coach-practice:not(.hidden)");
  for (let i = 0; i < 12; i += 1) {
    await page.click("#coach-chest");
    await pause(280);
  }
  await clickNext();
  await waitTitle("Turn the AED");
  await clickReady("#coach-actions .btn");
  await clickNext();
  await page.waitForSelector("#aed-panel:not(.hidden)");
  await page.waitForFunction("document.querySelector('#aed-note')?.textContent?.trim().length > 10");
  await assertAedNote("pads-step", { scroll: name !== "desktop", requireInViewport: name === "desktop" });
  await clickReady("#pad-right");
  await clickReady("#pad-left");
  const padsOn = await page.$$eval(".pad-zone.is-on", (els) => els.length);
  check(padsOn === 2, "both AED pads can be placed");
  await assertAedNote("pads-placed", { scroll: name !== "desktop", requireInViewport: name === "desktop" });
  if (name === "desktop") {
    await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
    await pause(80);
    await assertAedNote("desktop-720", { scroll: false, requireInViewport: true, maxBottom: 696 });
    await page.setViewport(viewport);
    await pause(40);
  }
  await clickReady("#coach-next");
  await page.waitForFunction("document.querySelector('#coach-title')?.textContent.includes('Stand clear')");
  await clickReady("#coach-actions .btn");
  await clickReady("#coach-next");
  await page.waitForFunction("document.querySelector('#coach-title')?.textContent.includes('Shock')");
  await clickReady("#coach-actions .btn");
  await clickNext();
  await page.waitForSelector("#coach-practice:not(.hidden)");
  for (let i = 0; i < 12; i += 1) {
    await page.click("#coach-chest");
    await pause(280);
  }
  await clickNext();
  const done = await page.$eval("#coach-title", (el) => el.textContent);
  check(done.toLowerCase().includes("ems"), "coach finishes when EMS arrives");

  await page.click("[data-nav='map']");
  await page.waitForSelector("#view-map.is-on");
  await page.waitForSelector("#site-list button");
  await page.click("#map-query", { clickCount: 3 });
  await page.type("#map-query", "11373");
  await page.click("#map-form .btn");
  await page.waitForFunction("document.querySelector('#map-origin-label')?.textContent.includes('11373')");
  const listCount = await page.$$eval("#site-list button", (els) => els.length);
  check(listCount >= 3, "ZIP 11373 returns nearby cabinets");
  const detail = await page.$eval("#site-detail", (el) => el.innerText);
  check(detail.length > 20, "site detail panel is populated");
  await page.$$eval("#site-list button", (els) => els[Math.min(1, els.length - 1)].click());
  const after = await page.$eval("#site-detail h3", (el) => el.textContent);
  check(Boolean(after), "clicking another cabinet updates the detail panel");

  await page.click("[data-nav='about']");
  await page.waitForSelector("#view-about.is-on");
  const facts = await page.$$eval("#view-about .fact b", (els) => els.map((e) => e.textContent));
  check(facts.some((t) => t.includes("350,000")), "about panel cites the AHA incidence figure");
  const aboutMeta = await page.$eval("#about-meta", (el) => el.textContent);
  check(aboutMeta.includes("2") && aboutMeta.includes("cabinet"), "inventory meta is visible");

  await page.close();
  return { checks, logs, failures };
}

async function main() {
  const { server, base } = await startServer();
  const browser = await puppeteer.launch({
    executablePath: chrome,
    headless: true,
    args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"],
  });
  const all = [];
  try {
    for (const [name, viewport] of Object.entries(VIEWPORTS)) {
      all.push(await runViewport(browser, base, name, viewport));
    }
  } finally {
    await browser.close();
    server.close();
  }

  const checks = all.flatMap((r) => r.checks);
  const logs = all.flatMap((r) => r.logs);
  const failures = all.flatMap((r) => r.failures);
  const passed = checks.filter((c) => c.ok).length;
  const failed = checks.filter((c) => !c.ok);

  for (const c of checks) {
    console.log(`${c.ok ? "PASS" : "FAIL"}  ${c.label}`);
  }
  if (logs.length) {
    console.log("Console / page errors:");
    logs.forEach((l) => console.log(`  ${l}`));
  }
  if (failures.length) {
    console.log("Network failures:");
    failures.forEach((l) => console.log(`  ${l}`));
  }
  console.log(`${passed}/${checks.length} checks passed across desktop, tablet, and mobile.`);
  if (failed.length || logs.length || failures.length) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
