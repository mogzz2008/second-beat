/**
 * Practice scenes. Coordinates are official inventory points or a Census
 * ZCTA centroid — never a private home address.
 */
export const SCENARIOS = [
  {
    id: "queens-center",
    title: "Lunch at Queens Center",
    place: "Queens Center Mall, Elmhurst",
    time: "A weekday lunch hour",
    hook: "In the aisle between tables, a stranger folds and does not get up.",
    detail:
      "You are at Queens Center Mall, 90-15 Queens Boulevard. The official city inventory lists a Macy's cabinet in this mall, at 90-01 Queens Boulevard, and Lost Battalion Hall, a Parks recreation center, a short walk east on Queens Boulevard.",
    // Official Macy's Inc. - 71001 - Queens Center inventory coordinate.
    lat: 40.73395591,
    lon: -73.87197372,
    originLabel: "Macy's at Queens Center Mall (official inventory)",
    aedHint: "Send someone to Macy's — the inventory lists two cabinets here, marked Queens Center Mall — and start compressions now.",
    homeHint: false,
    zip: "11373",
  },
  {
    id: "lost-battalion",
    title: "Friday night at the rec center",
    place: "Lost Battalion Hall Recreation Center",
    time: "Friday evening",
    hook: "A pickup game stops mid-court. Someone is down and not answering.",
    detail:
      "Lost Battalion Hall is a New York City Parks recreation center at 93-29 Queens Boulevard. It appears in the official AED inventory, first floor.",
    // Official inventory coordinate for Lost Battalion Hall.
    lat: 40.73146237,
    lon: -73.86604309,
    originLabel: "Lost Battalion Hall (official inventory)",
    aedHint: "This building has a registered first-floor cabinet. Send someone to the front desk and the marked wall case.",
    homeHint: false,
    zip: "11374",
  },
  {
    id: "is5",
    title: "Community night at I.S. 5",
    place: "I.S. 5 — The Walter Crowley Intermediate School",
    time: "A school-sponsored evening",
    hook: "In the gym, a parent assisting the night drops and does not get up.",
    detail:
      "New York State Education Law § 917 requires an AED in each instructional school facility. The inventory lists cabinets at I.S. 5, 50-40 Jacobus Street, including the main entrance and the third floor outside elevator A.",
    // Filled at runtime from the inventory so the pin cannot drift from official data.
    match: { name: "I.S. 5 - The Walter Crowley Intermediate School", zip: "11373" },
    aedHint: "Look for the marked cabinet at the main entrance first, then the third-floor cabinet outside elevator A.",
    homeHint: false,
    zip: "11373",
  },
  {
    id: "home-elmhurst",
    title: "Sunday dinner at home",
    place: "A residential block in Elmhurst",
    time: "Sunday evening",
    hook: "At the table, someone slumps and does not answer when you say their name.",
    detail:
      "The American Heart Association reports that most out-of-hospital cardiac arrests happen at home. This scene is pinned to the Census 2020 centroid for ZIP 11373 — not to anyone's address. The nearest registered cabinet may be in a school that is closed. Start CPR. Stay on the phone with 911.",
    // Placeholder; replaced with the official 11373 ZCTA centroid at data load.
    zip: "11373",
    useZipCentroid: true,
    aedHint: "If someone can reach a marked public cabinet, send them. Do not leave the person alone to go hunting. Keep pushing until EMS arrives.",
    homeHint: true,
  },
];

export function resolveScenarios(sites, zips) {
  return SCENARIOS.map((scene) => {
    const next = { ...scene };
    if (scene.useZipCentroid) {
      const zip = zips.find((z) => z.zip === scene.zip);
      if (!zip) throw new Error(`missing ZIP centroid for scenario ${scene.id}`);
      next.lat = zip.lat;
      next.lon = zip.lon;
      next.originLabel = `ZIP ${scene.zip} centroid (U.S. Census 2020 Gazetteer)`;
    }
    if (scene.match) {
      const site = sites.find(
        (s) => s.name === scene.match.name && (!scene.match.zip || s.zip === scene.match.zip),
      );
      if (!site) throw new Error(`missing inventory site for scenario ${scene.id}`);
      next.lat = site.lat;
      next.lon = site.lon;
      next.originLabel = `${site.name} (official inventory)`;
      next.site = site;
    }
    if (!Number.isFinite(next.lat) || !Number.isFinite(next.lon)) {
      throw new Error(`scenario ${scene.id} is missing coordinates`);
    }
    return next;
  });
}

export function scenarioById(scenarios, id) {
  return scenarios.find((s) => s.id === id) ?? null;
}
