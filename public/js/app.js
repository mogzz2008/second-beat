import { acceptTap, analyzeTaps, BeatClock, TARGET_BPM } from "./beat.js";
import { formatDistance, walkMinutes, boundsOf } from "./geo.js";
import { searchSites, originFromQuery, formatFloors, cabinetLabel, directionsUrl } from "./aed.js";
import {
  STEPS,
  createSession,
  canAdvance,
  applyAction,
  advance,
  hitPad,
  padsReady,
  compressionPracticeReady,
} from "./coach.js";
import { resolveScenarios } from "./scenarios.js";
import { Soundbed } from "./audio.js";
import { createPulse } from "./pulse.js";
import { createMap } from "./map.js";

const ELMHURST_ZIP = "11373";
const VIEWS = ["practice", "scenes", "coach", "map", "about"];

const $ = (id) => document.getElementById(id);

const state = {
  sites: [],
  zips: [],
  meta: null,
  scenarios: [],
  clock: new BeatClock(),
  sound: new Soundbed(),
  pulse: null,
  map: null,
  view: "practice",
  homeTaps: [],
  coachTaps: [],
  session: null,
  scenario: null,
  origin: null,
  selected: null,
  results: [],
};

function setStatus(el, timing, idle) {
  const status = timing?.status || "none";
  const label =
    timing && timing.count ? `${timing.label} · ${Math.round(timing.bpm || 0)}` : idle;
  el.dataset.tone = status;
  el.textContent = label;
  return status;
}

function setBpm(el, timing) {
  const value = timing?.bpm ? Math.round(timing.bpm) : TARGET_BPM;
  el.innerHTML = `${value}<small>BPM</small>`;
}

function flash(button) {
  button.classList.add("is-hit");
  window.setTimeout(() => button.classList.remove("is-hit"), 90);
}

async function unlock() {
  await state.sound.unlock();
  if (!state.clock.running) state.clock.start();
}

function tapHome() {
  const now = performance.now();
  state.homeTaps = acceptTap(state.homeTaps, now);
  const timing = analyzeTaps(state.homeTaps, now);
  const status = setStatus($("home-status"), timing, "Tap the circle. Match the beat.");
  setBpm($("home-bpm"), timing);
  state.pulse?.setStatus(status);
  state.pulse?.setEnergy(0.4 + timing.inRangeRatio * 0.6);
  flash($("home-chest"));
  if (timing.count >= 2) {
    if (status === "locked" || status === "in-range") state.sound.tapGood();
    else state.sound.tapOff();
  }
}

function tapCoach() {
  const now = performance.now();
  state.coachTaps = acceptTap(state.coachTaps, now);
  const timing = analyzeTaps(state.coachTaps, now);
  const status = setStatus($("coach-status"), timing, "Start pushing");
  setBpm($("coach-bpm"), timing);
  state.pulse?.setStatus(status);
  flash($("coach-chest"));
  if (timing.count >= 2) {
    if (status === "locked" || status === "in-range") state.sound.tapGood();
    else state.sound.tapOff();
  }
  if (state.session?.stepId === "compress" || state.session?.stepId === "resume") {
    $("coach-next").disabled = !canAdvance(state.session) || !compressionPracticeReady(timing);
    if (timing.count >= 8) $("coach-next").disabled = false;
  }
}

function navButtons(view) {
  document.querySelectorAll("[data-nav]").forEach((btn) => {
    if (btn.classList.contains("wordmark")) return;
    if (btn.matches("button[data-nav]")) {
      btn.setAttribute("aria-current", btn.getAttribute("data-nav") === view ? "page" : "false");
    }
  });
}

function showView(view, extra) {
  const next = VIEWS.includes(view) ? view : "practice";
  state.view = next;
  document.querySelectorAll(".view").forEach((el) => {
    el.classList.toggle("is-on", el.id === `view-${next}`);
  });
  navButtons(next);
  window.scrollTo(0, 0);
  if (next === "map") {
    window.requestAnimationFrame(() => {
      state.map?.resize();
      state.map?.draw();
    });
  }
  if (next === "coach" && extra) startCoach(extra);
  const hash = next === "coach" && extra ? `#coach/${extra}` : `#${next}`;
  if (window.location.hash !== hash) window.history.replaceState(null, "", hash);
}

function parseHash() {
  const raw = window.location.hash.replace(/^#/, "");
  const [view, extra] = raw.split("/");
  if (view === "coach") showView("coach", extra);
  else showView(view || "practice");
}

function renderScenes() {
  const grid = $("scene-grid");
  grid.innerHTML = "";
  for (const scene of state.scenarios) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "scene-card";
    btn.innerHTML = `<span class="place">${scene.place}</span><h3>${scene.title}</h3><p>${scene.hook}</p>`;
    btn.addEventListener("click", () => showView("coach", scene.id));
    grid.appendChild(btn);
  }
}

function renderProgress(session) {
  const root = $("coach-progress");
  root.innerHTML = "";
  const idx = STEPS.findIndex((s) => s.id === session.stepId);
  STEPS.forEach((step, i) => {
    const mark = document.createElement("i");
    if (i < idx) mark.className = "is-done";
    if (i === idx) mark.className = "is-on";
    root.appendChild(mark);
  });
}

function startCoach(id) {
  const scene = state.scenarios.find((s) => s.id === id) || state.scenarios[0];
  state.scenario = scene;
  state.session = createSession(scene);
  state.coachTaps = [];
  renderCoach();
}

function renderCoach() {
  const session = state.session;
  const scene = state.scenario;
  if (!session || !scene) return;
  const step = STEPS.find((s) => s.id === session.stepId);
  $("coach-kicker").textContent = `${scene.title} · ${scene.time}`;
  $("coach-title").textContent = step.title;
  $("coach-action").textContent = step.action;
  $("coach-extra").textContent =
    session.stepId === "scene"
      ? scene.detail
      : session.stepId === "call" || session.stepId === "aed-on"
        ? scene.aedHint
        : session.stepId === "done"
          ? "This was practice. Take a certified course when you can — start at cpr.heart.org."
          : scene.homeHint && session.stepId === "compress"
            ? scene.aedHint
            : "";
  renderProgress(session);

  const actions = $("coach-actions");
  actions.innerHTML = "";
  const add = (label, action, className = "btn") => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = className;
    btn.textContent = label;
    btn.addEventListener("click", () => {
      state.session = applyAction(state.session, action);
      if (action === "power-aed") state.sound.powerOn();
      if (action === "stand-clear") state.sound.standClear();
      if (action === "shock") state.sound.shock();
      renderCoach();
    });
    actions.appendChild(btn);
    return btn;
  };

  if (session.stepId === "scene") {
    const b = add(session.safetyConfirmed ? "Scene looks safe" : "The scene is safe", "confirm-safe");
    if (session.safetyConfirmed) b.disabled = true;
  }
  if (session.stepId === "call") {
    const call = add(session.called911 ? "911 is called" : "I called 911 (practice)", "call-911");
    if (session.called911) call.disabled = true;
    const send = add(session.sentForAed ? "Someone is getting the AED" : "Send someone for an AED", "send-aed", "btn-ghost");
    if (session.sentForAed) send.disabled = true;
  }
  if (session.stepId === "aed-on") {
    const b = add(session.aedPowered ? "AED is on" : "Turn the AED on", "power-aed");
    if (session.aedPowered) b.disabled = true;
  }
  if (session.stepId === "aed-clear") {
    const b = add(session.stoodClear ? "Everyone is clear" : "Stand clear", "stand-clear");
    if (session.stoodClear) b.disabled = true;
  }
  if (session.stepId === "aed-shock") {
    const b = add(session.shocked ? "Shock delivered" : "Press shock (practice)", "shock");
    b.disabled = session.shocked || !session.stoodClear || !padsReady(session);
  }

  const practicing = session.stepId === "compress" || session.stepId === "resume";
  $("coach-practice").classList.toggle("hidden", !practicing);
  const showAed = session.stepId.startsWith("aed") || session.stepId === "resume";
  $("aed-panel").classList.toggle("hidden", !showAed);
  document.querySelector(".coach-shell")?.classList.toggle("is-single", !showAed);
  window.scrollTo(0, 0);
  $("pad-right").classList.toggle("is-on", session.pads.right);
  $("pad-left").classList.toggle("is-on", session.pads.left);
  $("aed-note").textContent = padsReady(session)
    ? "Both pads are on. Listen to the device. Do not touch the person during analysis or shock."
    : "Tap the upper-right and lower-left circles to place the pads.";

  const next = $("coach-next");
  next.textContent = session.stepId === "done" ? "Find nearby AEDs" : session.stepId === "resume" ? "EMS arrives" : "Next";
  next.disabled = session.stepId !== "done" && !canAdvance(session);
  if (practicing) {
    const timing = analyzeTaps(state.coachTaps);
    if (!compressionPracticeReady(timing) && state.coachTaps.length < 8) next.disabled = true;
    else next.disabled = false;
  }
}

function onCoachNext() {
  if (!state.session) return;
  if (state.session.stepId === "done") {
    const scene = state.scenario;
    showView("map");
    if (scene) applyOrigin({ lat: scene.lat, lon: scene.lon, label: scene.originLabel, kind: "scene" }, "");
    return;
  }
  if (!canAdvance(state.session) && state.session.stepId !== "compress" && state.session.stepId !== "resume") return;
  state.session = advance(state.session);
  if (state.session.stepId === "compress" || state.session.stepId === "resume") state.coachTaps = [];
  renderCoach();
}

function placePad(event) {
  if (state.session?.stepId !== "aed-pads") return;
  const zone = event.target.closest?.(".pad-zone");
  const svg = event.currentTarget;
  const rect = svg.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width;
  const y = (event.clientY - rect.top) / rect.height;
  const id = zone?.dataset.pad || hitPad(x, y);
  if (!id) return;
  state.session = applyAction(state.session, id === "right" ? "pad-right" : "pad-left");
  state.sound.tapGood();
  renderCoach();
}

function defaultOrigin() {
  const zip = state.zips.find((z) => z.zip === ELMHURST_ZIP);
  if (zip) {
    return {
      lat: zip.lat,
      lon: zip.lon,
      zip: zip.zip,
      label: `Elmhurst · ${zip.zip}`,
      kind: "neighborhood",
    };
  }
  return { lat: 40.7365, lon: -73.882, label: "Elmhurst", kind: "neighborhood" };
}

function renderChips() {
  const root = $("map-chips");
  root.innerHTML = "";
  const preferred = [
    "Elmhurst",
    "Jackson Heights",
    "Rego Park",
    "Forest Hills",
    "Astoria",
    "Long Island City",
    "Flushing",
    "Woodside",
    "Jamaica",
    "Williamsburg",
    "Downtown Brooklyn",
    "Harlem",
    "Upper West Side",
    "Financial District",
    "Fordham",
    "St. George",
  ];
  const named = [];
  const seen = new Set();
  for (const name of preferred) {
    const z = state.zips.find((item) => (item.names || []).includes(name));
    if (z && !seen.has(z.zip)) {
      named.push({ zip: z, name });
      seen.add(z.zip);
    }
  }
  for (const z of state.zips.filter((item) => item.names?.length && !seen.has(item.zip))) {
    named.push({ zip: z, name: z.names[0] });
  }
  for (const { zip: z, name } of named) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip";
    chip.textContent = name;
    chip.addEventListener("click", () => {
      $("map-query").value = name;
      applyOrigin({ lat: z.lat, lon: z.lon, zip: z.zip, label: `${name} · ${z.zip}`, kind: "neighborhood" }, name);
    });
    root.appendChild(chip);
  }
}

function renderResults() {
  const list = $("site-list");
  list.innerHTML = "";
  for (const row of state.results) {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    const dist = Number.isFinite(row.meters) ? formatDistance(row.meters) : "";
    const walk = Number.isFinite(row.meters) ? walkMinutes(row.meters) : null;
    btn.className = state.selected === row.site ? "is-on" : "";
    btn.innerHTML = `<strong>${row.site.name}</strong><small>${row.site.address} · ${row.site.borough}${dist ? ` · ${dist}` : ""}${walk ? ` · about ${walk} min walk` : ""}</small>`;
    btn.addEventListener("click", () => selectSite(row.site));
    li.appendChild(btn);
    list.appendChild(li);
  }
  $("map-origin-label").textContent = state.origin
    ? `Showing registered cabinets near ${state.origin.label}. ${state.results.length} closest matches.`
    : "";
  document.querySelectorAll("#map-chips .chip").forEach((chip) => {
    chip.classList.toggle("is-on", Boolean(state.origin?.label?.startsWith(chip.textContent)));
  });
}

function renderDetail(site) {
  const panel = $("site-detail");
  if (!site) {
    panel.hidden = true;
    panel.innerHTML = "";
    return;
  }
  panel.hidden = false;
  const row = state.results.find((r) => r.site === site);
  const dist = Number.isFinite(row?.meters) ? `${formatDistance(row.meters)} away` : "";
  panel.innerHTML = `
    <h3>${site.name}</h3>
    <p>${site.address}<br />${site.borough}${site.zip ? ` · ${site.zip}` : ""}</p>
    <p><strong>${site.type}</strong> · ${cabinetLabel(site.count)}</p>
    <p>Recorded location: ${formatFloors(site.floors)}</p>
    <p class="tiny">${dist} Confirm the marked cabinet on site. This registry is not a live status feed.</p>
    <div class="cta-row">
      <a class="btn-ghost" href="${directionsUrl(site)}" rel="noopener noreferrer" target="_blank">Directions</a>
    </div>`;
}

function selectSite(site) {
  state.selected = site;
  state.map?.setSelected(site);
  renderResults();
  renderDetail(site);
}

function applyOrigin(origin, query) {
  state.origin = origin;
  const limit = 8;
  state.results = origin
    ? searchSites(state.sites, query, origin, limit)
    : searchSites(state.sites, query, defaultOrigin(), limit);
  state.map?.setOrigin(origin);
  state.map?.setHighlights(state.results.map((r) => r.site));
  if (origin) {
    const points = [origin, ...state.results.map((r) => r.site)];
    state.map?.fit(boundsOf(points), 0.28);
  }
  selectSite(state.results[0]?.site ?? null);
}

function onSearch(event) {
  event.preventDefault();
  const query = $("map-query").value;
  const fromZip = originFromQuery(query, state.zips);
  applyOrigin(fromZip || state.origin || defaultOrigin(), fromZip ? "" : query);
}

function useLocation() {
  if (!navigator.geolocation) {
    $("map-origin-label").textContent = "This browser cannot share a location. Search a ZIP instead.";
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      applyOrigin(
        {
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          label: "Your current location (this device only)",
          kind: "geolocation",
        },
        "",
      );
    },
    () => {
      $("map-origin-label").textContent =
        "Location was blocked or failed. Nothing was stored. Search a ZIP code instead.";
    },
    { enableHighAccuracy: false, timeout: 8000, maximumAge: 0 },
  );
}

function syncMute() {
  const muted = state.sound.isMuted();
  const btn = $("mute-btn");
  btn.setAttribute("aria-pressed", muted ? "true" : "false");
  btn.textContent = muted ? "Sound off" : "Sound on";
}

function scheduleThumps() {
  let last = -1;
  const tick = () => {
    if (state.clock.running) {
      const idx = state.clock.beatIndex();
      if (idx !== last) {
        last = idx;
        state.sound.thump();
      }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

async function loadJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Failed to load ${path}`);
  return res.json();
}

async function init() {
  const [sites, zips, boroughs, meta] = await Promise.all([
    loadJson("./data/aeds.json"),
    loadJson("./data/zips.json"),
    loadJson("./data/boroughs.json"),
    loadJson("./data/meta.json"),
  ]);
  state.sites = sites;
  state.zips = zips;
  state.meta = meta;
  state.scenarios = resolveScenarios(sites, zips);

  $("about-meta").textContent = `Inventory retrieved ${meta.retrieved}, publisher last updated ${meta.rowsUpdated}. ${meta.sites} sites, ${meta.cabinetTotal} registered cabinets from ${meta.rawRows} official rows. ${meta.disclaimer}`;

  renderScenes();
  renderChips();

  state.clock.start();
  state.pulse = createPulse($("pulse-canvas"), state.clock);
  state.pulse.start();
  window.addEventListener("resize", () => state.pulse.resize());

  state.map = createMap($("map-canvas"), {
    boroughs,
    sites,
    onSelect: (site) => selectSite(site),
  });
  state.map.resize();
  window.addEventListener("resize", () => state.map.resize());
  applyOrigin(defaultOrigin(), "");

  syncMute();
  $("mute-btn").addEventListener("click", async () => {
    await unlock();
    state.sound.toggle();
    syncMute();
  });

  document.addEventListener(
    "pointerdown",
    () => {
      unlock();
    },
    { once: true },
  );

  $("home-chest").addEventListener("click", async () => {
    await unlock();
    tapHome();
  });
  $("coach-chest").addEventListener("click", async () => {
    await unlock();
    tapCoach();
  });
  document.addEventListener("keydown", async (event) => {
    if (event.code !== "Space") return;
    const tag = event.target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON") return;
    event.preventDefault();
    await unlock();
    if (state.view === "coach" && (state.session?.stepId === "compress" || state.session?.stepId === "resume")) {
      tapCoach();
    } else if (state.view === "practice") {
      tapHome();
    }
  });

  document.querySelectorAll("[data-nav]").forEach((el) => {
    el.addEventListener("click", (event) => {
      const view = el.getAttribute("data-nav");
      if (el.tagName === "A") event.preventDefault();
      showView(view);
    });
  });
  $("coach-next").addEventListener("click", onCoachNext);
  $("aed-board").querySelector("svg").addEventListener("click", placePad);
  $("map-form").addEventListener("submit", onSearch);
  $("use-location").addEventListener("click", useLocation);
  window.addEventListener("hashchange", parseHash);

  scheduleThumps();
  parseHash();

  window.__secondBeat = {
    unlock,
    tapHome,
    tapCoach,
    advance: () => {
      if (!state.session) return false;
      const next = $("coach-next");
      if (next?.disabled && state.session.stepId !== "done") return false;
      onCoachNext();
      return true;
    },
    title: () => $("coach-title")?.textContent || "",
    nextDisabled: () => Boolean($("coach-next")?.disabled),
    getSession: () => state.session,
    getTaps: (which) => (which === "coach" ? state.coachTaps.length : state.homeTaps.length),
  };
}

init().catch((err) => {
  console.error(err);
  const hero = $("hero-title");
  if (hero) hero.textContent = "Second Beat could not load the official inventory.";
});
