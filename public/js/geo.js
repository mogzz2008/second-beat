/** Earth radius in meters (mean). */
export const EARTH_RADIUS_M = 6371000;

const RAD = Math.PI / 180;

export function toRadians(degrees) {
  return degrees * RAD;
}

/**
 * Great-circle distance in meters using the haversine formula.
 * @param {{lat:number, lon:number}} a
 * @param {{lat:number, lon:number}} b
 */
export function haversineMeters(a, b) {
  const dLat = toRadians(b.lat - a.lat);
  const dLon = toRadians(b.lon - a.lon);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function metersToMiles(meters) {
  return meters / 1609.344;
}

/**
 * Short walking-scale label. Under 1000 ft uses feet; otherwise miles.
 * @param {number} meters
 */
export function formatDistance(meters) {
  if (!Number.isFinite(meters) || meters < 0) return "—";
  const feet = meters * 3.280839895;
  if (feet < 1000) return `${Math.round(feet)} ft`;
  const miles = metersToMiles(meters);
  const digits = miles < 10 ? 1 : 0;
  return `${miles.toFixed(digits)} mi`;
}

/**
 * Nearest sites to an origin, closest first.
 * @param {{lat:number, lon:number}} origin
 * @param {Array<{lat:number, lon:number}>} sites
 * @param {number} [limit]
 */
export function nearestSites(origin, sites, limit = 8) {
  return sites
    .map((site) => ({ site, meters: haversineMeters(origin, site) }))
    .sort((a, b) => a.meters - b.meters)
    .slice(0, limit);
}

/** Web Mercator helpers for the canvas map. */
export function projectMercator(lat, lon) {
  const x = (lon + 180) / 360;
  const sin = Math.sin(toRadians(lat));
  const y = 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI);
  return { x, y };
}

export function boundsOf(points) {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;
  for (const p of points) {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lon < minLon) minLon = p.lon;
    if (p.lon > maxLon) maxLon = p.lon;
  }
  return { minLat, maxLat, minLon, maxLon };
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/**
 * Walk minutes at 3 mph, rounded up to a whole minute.
 * @param {number} meters
 */
export function walkMinutes(meters) {
  if (!Number.isFinite(meters) || meters < 0) return null;
  const minutes = (metersToMiles(meters) / 3) * 60;
  return Math.max(1, Math.round(minutes));
}
