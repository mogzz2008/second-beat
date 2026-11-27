import { createServer } from "node:http";
import { mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const root = resolve(fileURLToPath(new URL("../public", import.meta.url)));
const outDir = resolve(fileURLToPath(new URL("../docs/screenshots", import.meta.url)));
const chrome = process.env.CHROME_PATH || "/usr/bin/google-chrome";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

function startServer() {
  return new Promise((resolveServer) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url || "/", "http://127.0.0.1");
      let rel = decodeURIComponent(url.pathname);
      if (rel.endsWith("/")) rel += "index.html";
      const file = normalize(join(root, rel));
      if (!file.startsWith(root)) {
        res.writeHead(403); res.end(); return;
      }
      try {
        res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream" });
        res.end(readFileSync(file));
      } catch (_err) {
        res.writeHead(404); res.end();
      }
    });
    server.listen(0, "127.0.0.1", () => resolveServer({ server, base: `http://127.0.0.1:${server.address().port}` }));
  });
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function shot(page, name) {
  const file = join(outDir, `${name}.png`);
  await pause(280);
  await page.screenshot({ path: file, type: "png" });
  const buf = readFileSync(file);
  if (buf.length < 8000) throw new Error(`${name} looks empty (${buf.length} bytes)`);
  console.log(`wrote ${file} (${buf.length} bytes)`);
}

async function main() {
  mkdirSync(outDir, { recursive: true });
  const { server, base } = await startServer();
  const browser = await puppeteer.launch({
    executablePath: chrome,
    headless: true,
    args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 2 });
    await page.goto(`${base}/`, { waitUntil: "networkidle0" });
    await page.click("#mute-btn");
    await shot(page, "01-home");

    for (let i = 0; i < 8; i += 1) {
      await page.click("#home-chest");
      await pause(280);
    }
    await shot(page, "02-home-beat");

    await page.click("[data-nav='scenes']");
    await page.waitForSelector("#view-scenes.is-on");
    await shot(page, "03-scenes");

    await page.click("#scene-grid .scene-card");
    await page.waitForSelector("#view-coach.is-on");
    await shot(page, "04-coach-scene");

    await page.click("#coach-actions .btn");
    await page.click("#coach-next");
    await page.click("#coach-next");
    await page.click("#coach-actions .btn");
    await page.click("#coach-next");
    await page.waitForSelector("#coach-practice:not(.hidden)");
    for (let i = 0; i < 10; i += 1) {
      await page.click("#coach-chest");
      await pause(280);
    }
    await shot(page, "05-coach-compress");

    await page.click("#coach-next");
    await page.click("#coach-actions .btn");
    await page.click("#coach-next");
    await page.click("#pad-right");
    await page.click("#pad-left");
    await shot(page, "06-aed-pads");

    await page.click("[data-nav='map']");
    await page.waitForSelector("#view-map.is-on");
    await page.click("#map-query", { clickCount: 3 });
    await page.type("#map-query", "Elmhurst");
    await page.click("#map-form .btn");
    await page.waitForSelector("#site-list button");
    await pause(400);
    await shot(page, "07-map-elmhurst");

    await page.click("[data-nav='about']");
    await page.waitForSelector("#view-about.is-on");
    await shot(page, "08-about");

    const mobile = await browser.newPage();
    await mobile.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await mobile.goto(`${base}/`, { waitUntil: "networkidle0" });
    await mobile.click("#mute-btn");
    await shot(mobile, "09-home-mobile");
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
