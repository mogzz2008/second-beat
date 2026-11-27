import { nearestSites } from "./geo.js";

const SEARCH_STOP = new Set([
  "the",
  "and",
  "of",
  "at",
  "in",
  "on",
  "for",
  "a",
  "an",
  "ps",
  "p.s.",
  "p.s",
  "is",
  "i.s.",
  "nyc",
]);

export function tokenizeQuery(query) {
  return String(query ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter((tok) => tok && !SEARCH_STOP.has(tok));
}

export function isZipQuery(query) {
  return /^\s*\d{5}\s*$/.test(String(query ?? ""));
}

/**
 * @param {string} query
 * @param {{name:string, address:string, zip:string, borough:string, type:string, floors:string[]}} site
 */
export function siteMatches(query, site) {
  const raw = String(query ?? "").trim().toLowerCase();
  if (!raw) return true;
  if (isZipQuery(raw)) return site.zip === raw.trim();
  const hay = `${site.name} ${site.address} ${site.zip} ${site.borough} ${site.type} ${(site.floors || []).join(" ")}`.toLowerCase();
  const tokens = tokenizeQuery(raw);
  if (!tokens.length) return true;
  return tokens.every((tok) => hay.includes(tok));
}

/**
 * Search sites by ZIP, name, or address. When an origin is given, results
 * are the nearest matches (or, for a plain ZIP, all cabinets near that ZIP's center).
 *
 * @param {object[]} sites
 * @param {string} query
 * @param {{lat:number, lon:number}|null} origin
 * @param {number} [limit]
 */
export function searchSites(sites, query, origin, limit = 8) {
  const matches = sites.filter((site) => siteMatches(query, site));
  const pool = matches.length ? matches : sites;
  if (origin) return nearestSites(origin, pool, limit);
  return pool.slice(0, limit).map((site) => ({ site, meters: null }));
}

/**
 * Resolve a typed query to a map origin using ZIP centroids and named neighborhoods.
 * @param {string} query
 * @param {Array<{zip:string, lat:number, lon:number, names?:string[]}>} zips
 */
export function originFromQuery(query, zips) {
  const raw = String(query ?? "").trim();
  if (!raw) return null;
  if (isZipQuery(raw)) {
    const zip = raw.trim();
    const hit = zips.find((z) => z.zip === zip);
    return hit ? { lat: hit.lat, lon: hit.lon, zip: hit.zip, label: hit.names?.[0] ? `${hit.names[0]} · ${hit.zip}` : hit.zip, kind: "zip" } : null;
  }
  const needle = raw.toLowerCase();
  for (const z of zips) {
    for (const name of z.names || []) {
      if (name.toLowerCase() === needle) {
        return { lat: z.lat, lon: z.lon, zip: z.zip, label: `${name} · ${z.zip}`, kind: "neighborhood" };
      }
    }
  }
  const partial = zips.find((z) => (z.names || []).some((n) => n.toLowerCase().includes(needle)));
  if (partial) {
    const name = partial.names.find((n) => n.toLowerCase().includes(needle));
    return { lat: partial.lat, lon: partial.lon, zip: partial.zip, label: `${name} · ${partial.zip}`, kind: "neighborhood" };
  }
  return null;
}

export function formatFloors(floors) {
  const list = (floors || []).map((f) => String(f).trim()).filter(Boolean);
  if (!list.length) return "Floor not recorded";
  if (list.length === 1) return list[0];
  if (list.length === 2) return `${list[0]}; ${list[1]}`;
  return `${list[0]}; ${list[1]} +${list.length - 2} more`;
}

export function cabinetLabel(count) {
  const n = Number(count) || 0;
  return n === 1 ? "1 registered cabinet" : `${n} registered cabinets`;
}

export function directionsUrl(site) {
  const dest = `${site.lat},${site.lon}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`;
}
