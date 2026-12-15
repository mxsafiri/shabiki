// Deterministic course: the same seed gives every player (and the server) the same pitch.
// Distances are metres along the run; lanes are -1 (left), 0 (centre), 1 (right).
import { mulberry32, hashSeed, pick, int } from "./rng.mjs";

export const LANES = [-1, 0, 1];
export const LANE_W = 2.3;                 // metres between lane centres
export const COURSE_LEN = 3000;            // longer than anyone can run in 90 s
export const WARMUP = 60;                  // empty pitch at the start (tutorial space)

// Obstacle and pickup kinds
export const KIND = {
  token: "token", mult: "mult", boost: "boost", shield: "shield",
  cones: "cones",        // low: jump or change lane
  bar: "bar",            // training arch, high: slide or change lane
  tackle: "tackle",      // sliding tackle across lanes: jump or change lane
  defender: "defender",  // steps into your lane: change lane late, or skill move past him
  keeper: "keeper",      // goalkeeper zone: press skill to shoot past him
};
export const OBSTACLES = new Set([KIND.cones, KIND.bar, KIND.tackle, KIND.defender]);
export const PICKUPS = new Set([KIND.token, KIND.mult, KIND.boost, KIND.shield]);
export const KEEPER_LEN = 34;              // length of a goalkeeper zone

export function buildCourse(seed) {
  const r = mulberry32(typeof seed === "number" ? seed : hashSeed(String(seed)));
  const items = [];
  let id = 0;
  const add = (o) => { o.id = id++; items.push(o); return o; };
  const others = (lane) => LANES.filter((l) => l !== lane);
  const tokenLine = (d0, lane, n, arcOver = false) => {
    for (let i = 0; i < n; i++) {
      const t = n > 1 ? i / (n - 1) : 0;
      // Arc tokens follow a jump over the obstacle in the middle of the line
      const h = arcOver ? 0.55 + 1.2 * 4 * t * (1 - t) : 0.55;
      add({ kind: KIND.token, d: d0 + i * 2.2, lane, h: Math.round(h * 100) / 100 });
    }
  };

  // Opening: a gentle token line so the first five seconds already score
  tokenLine(18, 0, 8);
  let d = WARMUP + 10;
  let nextKeeper = 330;
  let nextPickup = 140;

  while (d < COURSE_LEN) {
    const k = Math.min(1, d / 2200);                  // difficulty 0 → 1
    const gap = 30 - 14 * k + r() * 6;                // metres between beats

    if (d >= nextKeeper) {
      add({ kind: KIND.keeper, d, len: KEEPER_LEN, phase: int(r, 0, 2) });
      tokenLine(d + 4, pick(r, LANES), 6);
      d += KEEPER_LEN + 16;
      nextKeeper = d + 380 + r() * 140;
      continue;
    }

    if (d >= nextPickup) {
      const kinds = [KIND.mult, KIND.boost, KIND.shield];
      add({ kind: kinds[int(r, 0, 2)], d, lane: pick(r, LANES), h: 0.8 });
      nextPickup = d + 150 + r() * 120;
    }

    const roll = r();
    if (roll < 0.22) {
      // Cones across 1–3 lanes (3 lanes only when it is later in the run): jump
      const n = k > 0.35 && r() < 0.3 ? 3 : r() < 0.55 ? 1 : 2;
      const lanes = n === 3 ? [...LANES] : n === 2 ? others(pick(r, LANES)) : [pick(r, LANES)];
      add({ kind: KIND.cones, d, lanes });
      const free = LANES.filter((l) => !lanes.includes(l));
      if (free.length) tokenLine(d - 6, pick(r, free), 6);
      else tokenLine(d - 6.6, pick(r, LANES), 7, true);
    } else if (roll < 0.42) {
      // Training arch with a high bar: slide under
      const n = k > 0.25 && r() < 0.35 ? 3 : r() < 0.5 ? 1 : 2;
      const lanes = n === 3 ? [...LANES] : n === 2 ? others(pick(r, LANES)) : [pick(r, LANES)];
      add({ kind: KIND.bar, d, lanes });
      tokenLine(d - 4, pick(r, lanes), 4);
    } else if (roll < 0.6) {
      // Sliding tackle sweeping from one side: covers two lanes when he arrives
      const from = r() < 0.5 ? -1 : 1;
      const lanes = from === -1 ? [-1, 0] : [0, 1];
      add({ kind: KIND.tackle, d, lanes, from });
      tokenLine(d - 5, -from, 5);
    } else if (roll < 0.82) {
      // Defender who steps across into the lane you are in when you get close
      add({ kind: KIND.defender, d, lane: pick(r, LANES), react: 15 + r() * 5 });
      tokenLine(d + 3, pick(r, LANES), 4);
    } else {
      // Breather: a long token run that switches lane
      const a = pick(r, LANES), b = pick(r, others(a));
      tokenLine(d, a, 5); tokenLine(d + 13, b, 5);
    }
    d += gap;
  }
  items.sort((a, b) => a.d - b.d || a.id - b.id);
  return { items, length: COURSE_LEN };
}

// First-time tutorial: one of each challenge, spaced out, with a prompt for each (see game.mjs).
export const TUTORIAL_STEPS = [
  { d: 40, kind: KIND.cones, lanes: [0], prompt: "jump", need: "J" },
  { d: 80, kind: KIND.bar, lanes: [-1, 0, 1], prompt: "slide", need: "S" },
  { d: 120, kind: KIND.cones, lanes: [0, 1], prompt: "left", need: "L" },
  { d: 160, kind: KIND.defender, lane: -1, react: 16, prompt: "skill", need: "K" },
  { d: 205, kind: KIND.keeper, phase: 0, prompt: "shoot", need: "K" },
];
export function buildTutorial() {
  const items = []; let id = 0;
  const add = (o) => { o.id = id++; items.push(o); return o; };
  for (let i = 0; i < 6; i++) add({ kind: KIND.token, d: 14 + i * 2.2, lane: 0, h: 0.55 });
  for (const s of TUTORIAL_STEPS) {
    const { prompt, need, ...it } = s;
    add(it.kind === KIND.keeper ? { ...it, len: KEEPER_LEN } : it);
    void prompt; void need;
  }
  for (let i = 0; i < 6; i++) add({ kind: KIND.token, d: 128 + i * 2.2, lane: -1, h: 0.55 });
  items.sort((a, b) => a.d - b.d || a.id - b.id);
  return { items, length: 280, tutorial: true };
}
