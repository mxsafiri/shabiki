// Stadium Rush simulation: movement, collisions and scoring at a fixed 60 steps a second.
// Pure arithmetic only (no Math.sin/cos/random), so the browser and the server replay the
// same inputs to the same result. The browser renders from it; the server replays a run's
// input log to compute the official score.
import { buildCourse, LANE_W, KIND, KEEPER_LEN } from "./course.mjs";

export const FPS = 60;
export const DT = 1 / FPS;
export const TUNING = {
  duration: 90,                 // seconds
  vStart: 12, vMax: 20, rampSec: 75,
  laneSpeed: 15,                // m/s sideways
  jumpV: 7.4, gravity: -22, fastFall: -16,
  slideSec: 0.75,
  stumbleSec: 0.9,
  skillSec: 0.55, skillCooldown: 1.1,
  boostSec: 3, boostMul: 1.35,
  multSec: 8,
  shieldSec: 12,
  inLane: 1.0,                  // metres either side of a lane centre that count as "in" it
};
export const POINTS = { token: 10, pickup: 20, clean: 15, dodge: 10, skillBeat: 40, goal: 150 };
export const ACTIONS = ["L", "R", "J", "S", "K"];

export const comboMult = (c) => (c >= 20 ? 4 : c >= 12 ? 3 : c >= 5 ? 2 : 1);

export function createSim(seedOrCourse, opts = {}) {
  const course = seedOrCourse && seedOrCourse.items ? seedOrCourse : buildCourse(seedOrCourse);
  const T = { ...TUNING, ...(opts.tuning || {}) };
  const items = course.items;
  const s = {
    frame: 0, t: 0, done: false,
    d: 0, v: T.vStart, x: 0, lane: 0, y: 0, vy: 0,
    slide: 0, slideQueued: false, stumble: 0, skill: 0, skillCd: 0,
    boost: 0, mult: 0, shield: 0,
    combo: 0, bestCombo: 0, bonus: 0, tokens: 0, hits: 0, goals: 0, shots: 0, skillBeats: 0, cleans: 0,
    next: 0,                    // index of the next course item not yet passed
    zone: null,                 // goalkeeper zone the player is in
    shotIn: new Set(),          // zones already shot in
    defenderLane: new Map(),    // defender id → lane he stepped into
  };
  const durationFrames = Math.round(T.duration * FPS);
  let events = [];
  const emit = (e) => events.push(e);

  const inLane = (lane) => { const dx = s.x - lane * LANE_W; return dx < T.inLane && dx > -T.inLane; };
  const award = (pts, comboAdd) => {
    s.bonus += pts * comboMult(s.combo);
    s.combo += comboAdd;
    if (s.combo > s.bestCombo) s.bestCombo = s.combo;
  };
  const hit = (id, kind) => {
    if (s.shield > 0) { s.shield = 0; emit({ type: "block", id, kind }); return; }
    s.stumble = T.stumbleSec; s.combo = 0; s.hits++; s.slide = 0; s.skill = 0;
    emit({ type: "hit", id, kind });
  };
  const keeperLane = (zone, frame) => [-1, 0, 1][(Math.floor(frame / 40) + zone.phase) % 3];

  function act(a) {
    if (s.done) return;
    if (a === "L" && s.lane > -1) { s.lane--; emit({ type: "lane", lane: s.lane }); }
    else if (a === "R" && s.lane < 1) { s.lane++; emit({ type: "lane", lane: s.lane }); }
    else if (a === "J") {
      if (s.y <= 0 && s.stumble <= 0) { s.vy = T.jumpV; s.slide = 0; s.slideQueued = false; emit({ type: "jump" }); }
    } else if (a === "S") {
      if (s.y > 0) { s.vy = T.fastFall; s.slideQueued = true; }
      else if (s.stumble <= 0) { s.slide = T.slideSec; emit({ type: "slide" }); }
    } else if (a === "K") {
      if (s.zone && !s.shotIn.has(s.zone.id)) {
        s.shotIn.add(s.zone.id); s.shots++;
        const kl = keeperLane(s.zone, s.frame);
        if (kl !== s.lane) { s.goals++; award(POINTS.goal, 2); emit({ type: "goal", id: s.zone.id, keeper: kl, lane: s.lane }); }
        else emit({ type: "save", id: s.zone.id, keeper: kl, lane: s.lane });
      } else if (s.skillCd <= 0 && s.stumble <= 0) {
        s.skill = T.skillSec; s.skillCd = T.skillCooldown; emit({ type: "skill" });
      }
    }
  }

  function resolve(it) {
    switch (it.kind) {
      case KIND.token: {
        const top = s.y + 1.2;
        if (inLane(it.lane) && it.h >= s.y - 0.2 && it.h <= top) {
          s.tokens++; s.bonus += POINTS.token * comboMult(s.combo) * (s.mult > 0 ? 2 : 1); s.combo++;
          if (s.combo > s.bestCombo) s.bestCombo = s.combo;
          emit({ type: "token", id: it.id });
        }
        break;
      }
      case KIND.mult: case KIND.boost: case KIND.shield:
        if (inLane(it.lane)) {
          if (it.kind === KIND.mult) s.mult = T.multSec;
          if (it.kind === KIND.boost) s.boost = T.boostSec;
          if (it.kind === KIND.shield) s.shield = T.shieldSec;
          award(POINTS.pickup, 1);
          emit({ type: "pickup", id: it.id, kind: it.kind });
        }
        break;
      case KIND.cones: case KIND.tackle: {
        const mine = it.lanes.some(inLane);
        const clear = it.kind === KIND.cones ? s.y > 0.5 : s.y > 0.6;
        if (mine && !clear) hit(it.id, it.kind);
        else if (mine) { s.cleans++; award(POINTS.clean, 1); emit({ type: "clean", id: it.id, kind: it.kind }); }
        break;
      }
      case KIND.bar: {
        const mine = it.lanes.some(inLane);
        if (mine && s.slide <= 0) hit(it.id, it.kind);
        else if (mine) { s.cleans++; award(POINTS.clean, 1); emit({ type: "clean", id: it.id, kind: it.kind }); }
        break;
      }
      case KIND.defender: {
        const dl = s.defenderLane.has(it.id) ? s.defenderLane.get(it.id) : it.lane;
        if (inLane(dl)) {
          if (s.skill > 0) { s.skillBeats++; award(POINTS.skillBeat, 2); emit({ type: "skillBeat", id: it.id }); }
          else hit(it.id, it.kind);
        } else if (s.defenderLane.has(it.id)) {
          award(POINTS.dodge, 1); emit({ type: "dodge", id: it.id });
        }
        break;
      }
      default: break;
    }
  }

  function step(actions) {
    if (s.done) return [];
    events = [];
    if (actions) for (const a of actions) act(a);

    // Timers
    const dec = (k) => { if (s[k] > 0) s[k] = s[k] - DT < 0 ? 0 : s[k] - DT; };
    ["slide", "stumble", "skill", "skillCd", "boost", "mult", "shield"].forEach(dec);

    // Speed
    const ramp = s.t / T.rampSec < 1 ? s.t / T.rampSec : 1;
    let v = T.vStart + (T.vMax - T.vStart) * ramp;
    if (s.boost > 0) v *= T.boostMul;
    if (s.stumble > 0) v *= 1 - 0.5 * (s.stumble / T.stumbleSec);
    s.v = v;
    s.d += v * DT;

    // Sideways towards the target lane
    const tx = s.lane * LANE_W, step = T.laneSpeed * DT;
    s.x = s.x < tx ? (s.x + step > tx ? tx : s.x + step) : (s.x - step < tx ? tx : s.x - step);

    // Jump arc and landing
    if (s.y > 0 || s.vy > 0) {
      s.vy += T.gravity * DT; s.y += s.vy * DT;
      if (s.y <= 0) { s.y = 0; s.vy = 0; emit({ type: "land" }); if (s.slideQueued) { s.slideQueued = false; s.slide = T.slideSec; emit({ type: "slide" }); } }
    }

    // Goalkeeper zones
    if (s.zone && s.d > s.zone.d + KEEPER_LEN) { if (!s.shotIn.has(s.zone.id)) emit({ type: "zoneMissed", id: s.zone.id }); s.zone = null; }

    // Items crossed this step (and defenders reacting ahead of the player)
    for (let i = s.next; i < items.length && items[i].d - 22 <= s.d; i++) {
      const it = items[i];
      if (it.kind === KIND.defender && !s.defenderLane.has(it.id) && s.d >= it.d - it.react) {
        s.defenderLane.set(it.id, s.lane);
        emit({ type: "defender", id: it.id, lane: s.lane });
      }
    }
    while (s.next < items.length && items[s.next].d <= s.d) {
      const it = items[s.next++];
      if (it.kind === KIND.keeper) { s.zone = it; emit({ type: "zone", id: it.id }); continue; }
      resolve(it);
    }

    s.frame++; s.t = s.frame * DT;
    if (s.frame >= durationFrames) { s.done = true; emit({ type: "end" }); }
    return events;
  }

  const score = () => Math.floor(s.d) + s.bonus;
  const summary = () => ({
    score: score(), distance: Math.floor(s.d), bonus: s.bonus, tokens: s.tokens, hits: s.hits,
    goals: s.goals, shots: s.shots, skillBeats: s.skillBeats, cleans: s.cleans, bestCombo: s.bestCombo, frames: s.frame,
  });
  return { course, state: s, step, score, summary, keeperLane, durationFrames, tuning: T };
}

// Server side: replay a run from its input log. inputs = [[frame, action], ...] sorted by frame.
export function replay(seed, inputs, opts = {}) {
  const sim = createSim(seed, opts);
  const byFrame = new Map();
  let last = -1;
  for (const pair of inputs) {
    if (!Array.isArray(pair) || pair.length !== 2) throw new Error("bad input");
    const [f, a] = pair;
    if (!Number.isInteger(f) || f < 0 || f >= sim.durationFrames || f < last || !ACTIONS.includes(a)) throw new Error("bad input");
    last = f;
    if (!byFrame.has(f)) byFrame.set(f, []);
    const list = byFrame.get(f);
    if (list.length >= 3) throw new Error("bad input");
    list.push(a);
  }
  while (!sim.state.done) sim.step(byFrame.get(sim.state.frame));
  return sim.summary();
}
