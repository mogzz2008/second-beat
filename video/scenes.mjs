export const VOICE = "en-US-JennyNeural";
export const RATE = "-3%";

export const scenes = [
  {
    id: "hook",
    extra: 2.6,
    segs: [
      {
        text: "This is Second Beat. When someone's heart stops, the first thing you have is your own two hands — and a pace of one hundred ten beats a minute.",
        act: async (h) => {
          await h.scrollTop();
          await h.sleep(300);
        },
      },
    ],
  },
  {
    id: "tempo",
    extra: 2.2,
    segs: [
      {
        text: "The American Heart Association's public rate is one hundred to one hundred twenty compressions a minute. Second Beat holds the middle: one ten. Tap the circle. Stay on the beat.",
        act: async (h) => {
          await h.scrollTop();
          await h.sleep(600);
          await h.tapBeat("#home-chest", 16);
        },
      },
    ],
  },
  {
    id: "scenes",
    segs: [
      {
        text: "Four rehearsals, pinned to official city coordinates, or a Census ZIP centroid — never a private home address.",
        act: async (h) => {
          await h.click("[data-nav='scenes']");
          await h.sleep(400);
          await h.hover("#scene-grid .scene-card:nth-child(1)");
          await h.sleep(700);
          await h.hover("#scene-grid .scene-card:nth-child(2)");
        },
      },
    ],
  },
  {
    id: "coach",
    extra: 2.4,
    segs: [
      {
        text: "Lunch hour at Queens Center Mall. A stranger is down. Check the scene. Call 911. Send someone for an AED.",
        act: async (h) => {
          await h.click("#scene-grid .scene-card");
          await h.sleep(500);
          await h.click("#coach-actions .btn");
          await h.sleep(400);
          await h.click("#coach-next");
          await h.sleep(450);
          await h.click("#coach-next");
          await h.sleep(450);
          await h.click("#coach-actions .btn");
          await h.sleep(350);
          await h.clickIf("#coach-actions .btn-ghost");
          await h.sleep(300);
          await h.click("#coach-next");
        },
      },
      {
        text: "Then push hard and fast in the center of the chest, and do not stop.",
        act: async (h) => {
          await h.sleep(200);
          await h.tapBeat("#coach-chest", 12);
        },
      },
    ],
  },
  {
    id: "aed",
    segs: [
      {
        text: "The official city inventory lists a Macy's cabinet in this mall. Turn the AED on. Place the pads. Stand clear. Shock if advised. Then go right back to the beat.",
        act: async (h) => {
          await h.goToStep("Turn the AED");
          await h.click("#coach-actions .btn");
          await h.sleep(300);
          await h.goToStep("Place the pads");
          await h.click("#pad-right");
          await h.sleep(280);
          await h.click("#pad-left");
          await h.sleep(350);
          await h.goToStep("Stand clear");
          await h.click("#coach-actions .btn");
          await h.sleep(300);
          await h.goToStep("Shock if advised");
          await h.click("#coach-actions .btn");
        },
      },
    ],
  },
  {
    id: "map",
    segs: [
      {
        text: "New York City publishes this registry under Local Law 91. It is not a live status feed — you still confirm the marked cabinet on site. In Elmhurst, official cabinets show up at schools, a senior center, and a rec hall a short walk away.",
        act: async (h) => {
          await h.click("[data-nav='map']");
          await h.sleep(600);
          await h.click("#map-chips .chip");
          await h.sleep(800);
          await h.click("#site-list li:nth-child(2) button");
          await h.sleep(900);
          await h.click("#site-list li:nth-child(3) button");
        },
      },
    ],
  },
  {
    id: "end",
    extra: 2.0,
    segs: [
      {
        text: "Second Beat. Practice the beat. Find a cabinet. Then take a real course when you can. This is education, not a certification. In a real emergency, call 911 first.",
        act: async (h) => {
          await h.endCard();
        },
      },
    ],
  },
];
