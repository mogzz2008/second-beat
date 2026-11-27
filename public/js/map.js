import { projectMercator, clamp } from "./geo.js";

const CITY = { minLon: -74.26, maxLon: -73.7, minLat: 40.49, maxLat: 40.92 };

export function viewForBounds(bounds, width, height, pad = 0.08) {
  const sw = projectMercator(bounds.minLat, bounds.minLon);
  const ne = projectMercator(bounds.maxLat, bounds.maxLon);
  const spanX = Math.max(1e-6, ne.x - sw.x);
  const spanY = Math.max(1e-6, sw.y - ne.y);
  const scale = (1 - pad * 2) * Math.min(width / spanX, height / spanY);
  const cx = (sw.x + ne.x) / 2;
  const cy = (sw.y + ne.y) / 2;
  return { scale, cx, cy };
}

export function projectView(lat, lon, view, width, height) {
  const p = projectMercator(lat, lon);
  return {
    x: width / 2 + (p.x - view.cx) * view.scale,
    y: height / 2 + (p.y - view.cy) * view.scale,
  };
}

export function unprojectView(x, y, view, width, height) {
  const mx = view.cx + (x - width / 2) / view.scale;
  const my = view.cy + (y - height / 2) / view.scale;
  const lon = mx * 360 - 180;
  const n = Math.PI - 2 * Math.PI * my;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat, lon };
}

function flattenRings(geom) {
  const polys = geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;
  return polys.map((poly) => poly[0]);
}

export function createMap(canvas, options) {
  const state = {
    canvas,
    boroughs: options.boroughs,
    sites: options.sites,
    origin: options.origin ?? null,
    selected: options.selected ?? null,
    highlights: options.highlights ?? [],
    width: 0,
    height: 0,
    view: { scale: 1, cx: 0.5, cy: 0.5 },
    dragging: false,
    lastX: 0,
    lastY: 0,
    reduced: options.reduced ?? false,
    onSelect: options.onSelect ?? null,
  };

  const fitCity = () => {
    state.view = viewForBounds(CITY, state.width, state.height, 0.1);
  };

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    state.width = Math.max(1, Math.round(rect.width));
    state.height = Math.max(1, Math.round(rect.height));
    canvas.width = Math.round(state.width * dpr);
    canvas.height = Math.round(state.height * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!state.view.scale || state.view.scale === 1) fitCity();
    draw();
  };

  function draw() {
    const ctx = canvas.getContext("2d");
    const { width: w, height: h, view } = state;
    ctx.clearRect(0, 0, w, h);

    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#160b12");
    bg.addColorStop(1, "#0a0709");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.beginPath();
    for (const feat of state.boroughs.features) {
      for (const ring of flattenRings(feat.geometry)) {
        ring.forEach(([lon, lat], i) => {
          const p = projectView(lat, lon, view, w, h);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.closePath();
      }
    }
    ctx.fillStyle = "#2a161d";
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = "rgba(244, 197, 109, 0.55)";
    ctx.stroke();
    ctx.restore();

    for (const feat of state.boroughs.features) {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      let n = 0;
      let sx = 0;
      let sy = 0;
      for (const ring of flattenRings(feat.geometry)) {
        for (const [lon, lat] of ring) {
          const p = projectView(lat, lon, view, w, h);
          sx += p.x;
          sy += p.y;
          n += 1;
          if (p.x < minX) minX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.x > maxX) maxX = p.x;
          if (p.y > maxY) maxY = p.y;
        }
      }
      if (!n) continue;
      const lx = sx / n;
      const ly = sy / n;
      if (lx < 0 || ly < 0 || lx > w || ly > h) continue;
      if (maxX - minX < 48) continue;
      ctx.font = "600 11px Sora, sans-serif";
      ctx.fillStyle = "rgba(246, 239, 232, 0.38)";
      ctx.textAlign = "center";
      ctx.fillText(String(feat.properties.name).toUpperCase(), lx, ly);
    }

    const r = clamp(1.8 + (view.scale - 18000) / 40000, 1.5, 4.2);
    ctx.fillStyle = "rgba(255, 90, 110, 0.9)";
    for (const site of state.sites) {
      const p = projectView(site.lat, site.lon, view, w, h);
      if (p.x < -8 || p.y < -8 || p.x > w + 8 || p.y > h + 8) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const mark = (point, color, radius, glow) => {
      if (!point) return;
      const p = projectView(point.lat, point.lon, view, w, h);
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius + 8, 0, Math.PI * 2);
      ctx.fillStyle = glow;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    };

    for (const hilt of state.highlights) {
      mark(hilt, "#f4c56d", 5, "rgba(244, 197, 109, 0.28)");
    }
    mark(state.origin, "#6ee0c4", 6, "rgba(110, 224, 196, 0.28)");
    mark(state.selected, "#fff6ea", 6.5, "rgba(255, 246, 234, 0.3)");
  }

  const hitTest = (x, y) => {
    let best = null;
    let bestDist = 16;
    for (const site of state.sites) {
      const p = projectView(site.lat, site.lon, state.view, state.width, state.height);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestDist) {
        best = site;
        bestDist = d;
      }
    }
    return best;
  };

  const pointer = (event) => {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  canvas.addEventListener("pointerdown", (event) => {
    canvas.setPointerCapture(event.pointerId);
    state.dragging = true;
    const p = pointer(event);
    state.lastX = p.x;
    state.lastY = p.y;
    state.downX = p.x;
    state.downY = p.y;
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!state.dragging) return;
    const p = pointer(event);
    const dx = p.x - state.lastX;
    const dy = p.y - state.lastY;
    state.view.cx -= dx / state.view.scale;
    state.view.cy -= dy / state.view.scale;
    state.lastX = p.x;
    state.lastY = p.y;
    draw();
  });
  const endDrag = (event) => {
    if (!state.dragging) return;
    state.dragging = false;
    const p = pointer(event);
    const moved = Math.hypot(p.x - (state.downX ?? p.x), p.y - (state.downY ?? p.y));
    if (moved < 6 && state.onSelect) {
      const site = hitTest(p.x, p.y);
      if (site) state.onSelect(site);
    }
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", () => {
    state.dragging = false;
  });
  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      const p = pointer(event);
      const before = unprojectView(p.x, p.y, state.view, state.width, state.height);
      const factor = event.deltaY > 0 ? 0.86 : 1.16;
      state.view.scale = clamp(state.view.scale * factor, 6000, 900000);
      const after = projectView(before.lat, before.lon, state.view, state.width, state.height);
      state.view.cx += (after.x - p.x) / state.view.scale;
      state.view.cy += (after.y - p.y) / state.view.scale;
      draw();
    },
    { passive: false },
  );

  return {
    resize,
    draw,
    fitCity,
    fit(bounds, pad = 0.16) {
      state.view = viewForBounds(bounds, state.width, state.height, pad);
      draw();
    },
    setOrigin(origin) {
      state.origin = origin;
      draw();
    },
    setSelected(selected) {
      state.selected = selected;
      draw();
    },
    setHighlights(highlights) {
      state.highlights = highlights;
      draw();
    },
    getView() {
      return { ...state.view };
    },
  };
}
