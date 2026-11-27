import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const rawDir = join(root, "data-raw");
const outDir = join(root, "public", "data");

const RETRIEVED = "2026-11-27";
const ROWS_UPDATED = "2026-07-15";

const TYPE_GROUPS = {
  "public schools": "School",
  "public school": "School",
  school: "School",
  schools: "School",
  "private schools": "School",
  "private school": "School",
  "colleges & universities": "College",
  "businesses & commercial spaces": "Business",
  "senior centers": "Senior center",
  "government buildings & services": "Government",
  "parks & recreation": "Parks & recreation",
  "health clubs & gyms": "Gym",
  museums: "Museum",
  "performance venues": "Performance venue",
  "health & social services": "Health & social services",
  "ferries & other transportation": "Transit",
  "houses of worship": "House of worship",
  "zoos & aquariums": "Zoo or aquarium",
  "nursing homes": "Nursing home",
  "stadiums & arenas": "Stadium",
  "child care": "Child care",
};

const BOROUGH = {
  manhattan: "Manhattan",
  brooklyn: "Brooklyn",
  queens: "Queens",
  bronx: "Bronx",
  "staten island": "Staten Island",
  "new york": "Manhattan",
};

function parseCsv(text) {
  const rows = [];
  let i = 0;
  const field = () => {
    if (text[i] === "\"") {
      let out = "";
      i += 1;
      while (i < text.length) {
        if (text[i] === "\"" && text[i + 1] === "\"") {
          out += "\"";
          i += 2;
          continue;
        }
        if (text[i] === "\"") {
          i += 1;
          break;
        }
        out += text[i];
        i += 1;
      }
      return out;
    }
    const start = i;
    while (i < text.length && text[i] !== "," && text[i] !== "\n" && text[i] !== "\r") i += 1;
    return text.slice(start, i);
  };
  const readRow = () => {
    const rec = [];
    while (i < text.length) {
      rec.push(field());
      if (text[i] === ",") {
        i += 1;
        continue;
      }
      if (text[i] === "\r") i += 1;
      if (text[i] === "\n") i += 1;
      break;
    }
    return rec;
  };
  const header = readRow();
  while (i < text.length) {
    const rec = readRow();
    if (rec.length === 1 && rec[0] === "" && i >= text.length) break;
    if (rec.every((c) => c === "")) continue;
    const obj = {};
    header.forEach((h, idx) => {
      obj[h] = rec[idx] ?? "";
    });
    rows.push(obj);
  }
  return rows;
}

function cleanText(value) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

function toNumber(value) {
  const n = Number.parseFloat(String(value).trim());
  return Number.isFinite(n) ? n : null;
}

function toInt(value) {
  const n = Number.parseInt(String(value).trim(), 10);
  return Number.isFinite(n) ? n : 0;
}

function normalizeZip(value) {
  const digits = String(value ?? "").replace(/\D/g, "");
  if (digits.length === 5) return digits;
  if (digits.length === 4) return digits.padStart(5, "0");
  return "";
}

function normalizeBorough(value) {
  const key = cleanText(value).toLowerCase();
  return BOROUGH[key] || (key ? cleanText(value) : "Unknown");
}

function normalizeType(value) {
  const key = cleanText(value).toLowerCase();
  return TYPE_GROUPS[key] || (key ? cleanText(value) : "Other");
}

function siteKey(name, address) {
  return `${name.toLowerCase()}||${address.toLowerCase()}`;
}

function median(nums) {
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
}

function r2(n) {
  return Math.round(n * 1e7) / 1e7;
}

function perpendicularDistance(p, a, b) {
  const [x, y] = p;
  const [x1, y1] = a;
  const [x2, y2] = b;
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (dx === 0 && dy === 0) return Math.hypot(x - x1, y - y1);
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
}

function douglasPeucker(points, epsilon) {
  if (points.length <= 2) return points;
  let maxDist = 0;
  let idx = 0;
  const first = points[0];
  const last = points[points.length - 1];
  for (let i = 1; i < points.length - 1; i += 1) {
    const d = perpendicularDistance(points[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      idx = i;
    }
  }
  if (maxDist > epsilon) {
    const left = douglasPeucker(points.slice(0, idx + 1), epsilon);
    const right = douglasPeucker(points.slice(idx), epsilon);
    return left.slice(0, -1).concat(right);
  }
  return [first, last];
}

function ringArea(ring) {
  let area = 0;
  for (let i = 0; i < ring.length - 1; i += 1) {
    area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return Math.abs(area) / 2;
}

function simplifyRing(ring, epsilon, minArea) {
  if (ring.length < 4) return null;
  const closed = ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1];
  const body = closed ? ring.slice(0, -1) : ring.slice();
  const simple = douglasPeucker(body, epsilon);
  if (simple.length < 3) return null;
  const out = simple.concat([simple[0]]);
  if (ringArea(out) < minArea) return null;
  return out.map(([x, y]) => [r2(x), r2(y)]);
}

function simplifyGeometry(geom, epsilon, minArea) {
  const polys = geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;
  const kept = [];
  for (const poly of polys) {
    const rings = [];
    poly.forEach((ring, idx) => {
      const simple = simplifyRing(ring, epsilon, idx === 0 ? minArea : minArea / 8);
      if (simple) rings.push(simple);
    });
    if (rings.length) kept.push(rings);
  }
  if (!kept.length) return null;
  return kept.length === 1 && geom.type === "Polygon"
    ? { type: "Polygon", coordinates: kept[0] }
    : { type: "MultiPolygon", coordinates: kept };
}

function loadZcta() {
  const text = readFileSync(join(rawDir, "zcta-centroids.tsv"), "utf8").trim().split("\n");
  const map = new Map();
  for (const line of text.slice(1)) {
    const [zip, lat, lon] = line.split("\t");
    const la = toNumber(lat);
    const lo = toNumber(lon);
    if (zip && la !== null && lo !== null) map.set(zip, { lat: la, lon: lo });
  }
  return map;
}

function main() {
  const csvText = readFileSync(join(rawDir, "aeds.csv"), "utf8");
  const rawRows = parseCsv(csvText);
  const dropped = [];
  const cabinets = [];

  for (const row of rawRows) {
    const name = cleanText(row.Entity_Name);
    const address = cleanText(row.Address);
    const lat = toNumber(row.Latitude);
    const lon = toNumber(row.Longitude);
    if (!name || !address || lat === null || lon === null) {
      dropped.push({ name, address, reason: "missing name, address, or coordinates" });
      continue;
    }
    if (lat < 40.4 || lat > 41.0 || lon < -74.4 || lon > -73.6) {
      dropped.push({ name, address, reason: "coordinate outside NYC area" });
      continue;
    }
    cabinets.push({
      name,
      address,
      floor: cleanText(row.Floor),
      borough: normalizeBorough(row.Borough),
      zip: normalizeZip(row.Zip),
      zipRaw: cleanText(row.Zip),
      type: normalizeType(row.Location_Type || row["Location Type"]),
      count: Math.max(1, toInt(row.AED_NumAeds)),
      lat,
      lon,
    });
  }

  const groups = new Map();
  for (const cab of cabinets) {
    const key = siteKey(cab.name, cab.address);
    let site = groups.get(key);
    if (!site) {
      site = {
        name: cab.name,
        address: cab.address,
        borough: cab.borough,
        zip: cab.zip,
        zipRaw: cab.zipRaw,
        type: cab.type,
        floors: [],
        count: 0,
        lats: [],
        lons: [],
      };
      groups.set(key, site);
    }
    site.count += cab.count;
    site.lats.push(cab.lat);
    site.lons.push(cab.lon);
    if (cab.floor && !site.floors.includes(cab.floor)) site.floors.push(cab.floor);
    if (!site.zip && cab.zip) site.zip = cab.zip;
  }

  const sites = [...groups.values()].map((site) => ({
    name: site.name,
    address: site.address,
    borough: site.borough,
    zip: site.zip,
    type: site.type,
    floors: site.floors,
    count: site.count,
    lat: r2(median(site.lats)),
    lon: r2(median(site.lons)),
  }));

  sites.sort((a, b) => a.borough.localeCompare(b.borough) || a.name.localeCompare(b.name) || a.address.localeCompare(b.address));

  const zcta = loadZcta();
  const zipBuckets = new Map();
  for (const site of sites) {
    if (!site.zip) continue;
    if (!zipBuckets.has(site.zip)) zipBuckets.set(site.zip, []);
    zipBuckets.get(site.zip).push(site);
  }

  const neighborhoods = [
    { name: "Elmhurst", zip: "11373" },
    { name: "Jackson Heights", zip: "11372" },
    { name: "Rego Park", zip: "11374" },
    { name: "Forest Hills", zip: "11375" },
    { name: "Astoria", zip: "11103" },
    { name: "Long Island City", zip: "11101" },
    { name: "Flushing", zip: "11354" },
    { name: "Jamaica", zip: "11432" },
    { name: "Woodside", zip: "11377" },
    { name: "Williamsburg", zip: "11211" },
    { name: "Downtown Brooklyn", zip: "11201" },
    { name: "Harlem", zip: "10027" },
    { name: "Upper West Side", zip: "10024" },
    { name: "Financial District", zip: "10005" },
    { name: "St. George", zip: "10301" },
    { name: "Fordham", zip: "10458" },
  ];

  const zips = [];
  const zipSet = new Set([...zipBuckets.keys(), ...neighborhoods.map((n) => n.zip)]);
  for (const zip of [...zipSet].sort()) {
    const gaz = zcta.get(zip);
    const bucket = zipBuckets.get(zip) || [];
    let lat = gaz?.lat ?? null;
    let lon = gaz?.lon ?? null;
    if ((lat === null || lon === null) && bucket.length) {
      lat = median(bucket.map((s) => s.lat));
      lon = median(bucket.map((s) => s.lon));
    }
    if (lat === null || lon === null) continue;
    const hoods = neighborhoods.filter((n) => n.zip === zip).map((n) => n.name);
    zips.push({
      zip,
      lat: r2(lat),
      lon: r2(lon),
      sites: bucket.length,
      names: hoods,
    });
  }

  const boroughRaw = JSON.parse(readFileSync(join(rawDir, "boroughs.geojson"), "utf8"));
  const boroughs = {
    type: "FeatureCollection",
    features: boroughRaw.features.map((feat) => {
      const name = feat.properties.boroname || feat.properties.BoroName || feat.properties.boro_name;
      const geom = simplifyGeometry(feat.geometry, 0.00035, 0.00002);
      if (!geom) throw new Error(`Failed to simplify borough ${name}`);
      return {
        type: "Feature",
        properties: { name },
        geometry: geom,
      };
    }),
  };

  const typeCounts = {};
  const boroughCounts = {};
  let cabinetTotal = 0;
  for (const site of sites) {
    typeCounts[site.type] = (typeCounts[site.type] || 0) + 1;
    boroughCounts[site.borough] = (boroughCounts[site.borough] || 0) + 1;
    cabinetTotal += site.count;
  }

  const meta = {
    title: "New York City Automated External Defibrillator (AED) Inventory",
    publisher: "NYC Department of Health and Mental Hygiene (DOHMH)",
    maintainedBy: "NYC REMSCO, supplemented by the NYC Department of Education",
    legal: "Published under New York City Local Law 91 of 2023. The registry is maintained under New York State Public Health Law § 3000-b (Public Access Defibrillation).",
    datasetId: "2er2-jqsx",
    url: "https://data.cityofnewyork.us/Health/New-York-City-Automated-External-Defibrillator-AED/2er2-jqsx",
    retrieved: RETRIEVED,
    rowsUpdated: ROWS_UPDATED,
    rawRows: rawRows.length,
    cabinets: cabinets.length,
    dropped: dropped.length,
    sites: sites.length,
    cabinetTotal,
    typeCounts,
    boroughCounts,
    boroughSource: {
      title: "Borough Boundaries",
      datasetId: "gthc-hcne",
      url: "https://data.cityofnewyork.us/City-Government/Borough-Boundaries/gthc-hcne",
    },
    zipSource: {
      title: "U.S. Census Bureau 2020 Gazetteer Files — ZCTA national",
      url: "https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2020_Gazetteer/2020_Gaz_zcta_national.zip",
    },
    disclaimer:
      "This is a registry extract, not a live cabinet-status feed. Some public AEDs — including many in MTA stations — may be missing. Confirm on-site signage. Second Beat is practice and public education, not a CPR certification and not medical advice. In a real emergency, call 911 first.",
  };

  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "aeds.json"), `${JSON.stringify(sites)}\n`);
  writeFileSync(join(outDir, "zips.json"), `${JSON.stringify(zips)}\n`);
  writeFileSync(join(outDir, "boroughs.json"), `${JSON.stringify(boroughs)}\n`);
  writeFileSync(join(outDir, "meta.json"), `${JSON.stringify(meta, null, 2)}\n`);
  writeFileSync(join(rawDir, "dropped-rows.json"), `${JSON.stringify(dropped, null, 2)}\n`);

  const boroughBytes = Buffer.byteLength(JSON.stringify(boroughs));
  console.log(
    `Built ${sites.length} sites (${cabinetTotal} cabinets from ${cabinets.length} rows, dropped ${dropped.length}). Borough map ${boroughBytes} bytes.`,
  );
}

main();
