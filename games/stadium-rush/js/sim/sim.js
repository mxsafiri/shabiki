// Stadium Rush simulation: deterministic, no rendering, no Math.sin/cos/random.
// The same file runs in the browser (to play), on the match server and in the API (to replay a run's
// inputs and compute the official score). Same seed + same inputs = same score on every machine.

export const RULES_VERSION = 1;
export const HZ = 60;
export const DT = 1 / HZ;
export const MATCH_SECONDS = 90;
export const MATCH_TICKS = MATCH_SECONDS * HZ;
export const LANE_W = 2.2;
export const ACTIONS = ["L", "R", "J", "S", "K"]; // left, right, jump, slide, skill

const RUN_SPEED_START = 12, RUN_SPEED_END = 22, RAMP_TICKS = 75 * HZ;
const LATERAL_SPEED = 17;
const JUMP_V = 8.2, GRAVITY = 26, FAST_FALL_V = -15;
const SLIDE_TICKS = 38, SKILL_TICKS = 32, SKILL_COOLDOWN = 3 * HZ;
const STUMBLE_TICKS = 54, RECOVER_TICKS = 30, INVULN_TICKS = 80;
const BOOST_TICKS = 3 * HZ, MULTI_TICKS = 8 * HZ, SHIELD_TICKS = 10 * HZ;
const LANE_HIT = 0.95;                  // |dx| below this = same lane for collisions
export const POINTS = { meter: 1, token: 15, clear: 100, nearMiss: 40, goal: 300, skillBeat: 150 };

// ---------- Seeded random (mulberry32: integer ops only, identical everywhere) ----------
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- Course ----------
// Obstacles: cone (jump or change lane), bar (slide under), def (defender who steps across lanes: change
// lane or skill past him), tackle (sliding tackle sweeping across lanes: jump), keeper (goal zone: keeper
// dives at your lane, so switch late or use a skill move to chip him).
// Items: token, x2 (score multiplier), boost, shield.
export function makeCourse(seed, { tutorial = false, length = 3200 } = {}) {
  const r = rng(seed);
  const pick = (arr) => arr[Math.floor(r() * arr.length)];
  const obstacles = [], items = [];
  const lanes = [-1, 0, 1];
  let z = 40;
  const tokenLine = (lane, z0, n, gap = 3.2, arcAt = -1) => {
    for (let i = 0; i < n; i++) {
      const dz = z0 + i * gap;
      let y = 1.0;
      if (arcAt >= 0) { const d = (dz - arcAt) / 3.4; if (d > -1 && d < 1) y = 1.0 + 1.3 * (1 - d * d); }
      items.push({ kind: "token", lane, z: dz, y });
    }
  };
  if (tutorial) {
    const steps = [["cone", 0], ["bar", 0], ["def", 0], ["tackle", 0], ["keeper", 0]];
    for (const [type] of steps) {
      if (type === "cone") { obstacles.push({ type, lane: 0, z }); obstacles.push({ type, lane: -1, z }); tokenLine(0, z - 9, 6, 3, z); }
      if (type === "bar") { for (const l of lanes) obstacles.push({ type, lane: l, z }); tokenLine(1, z - 12, 5); }
      if (type === "def") { obstacles.push({ type, lane: 0, to: 0, z }); tokenLine(-1, z - 10, 5); tokenLine(1, z - 10, 5); }
      if (type === "tackle") { obstacles.push({ type, lane: -1, to: 1, z }); tokenLine(0, z - 8, 5, 3, z); }
      if (type === "keeper") { obstacles.push({ type, lane: 0, z }); }
      z += 42;
    }
  }
  while (z < length) {
    const d = Math.min(1, z / 2000);                    // difficulty 0..1 by distance
    const gap = 30 - 15 * d + r() * 8;
    z += gap;
    const roll = r();
    const free = pick(lanes);
    const others = lanes.filter(l => l !== free);
    if (roll < 0.2) {                                     // cones: one or two lanes
      const n = d > 0.35 && r() < 0.6 ? 2 : 1;
      for (let i = 0; i < n; i++) obstacles.push({ type: "cone", lane: others[i], z });
      tokenLine(others[0], z - 9, 6, 3, z);
    } else if (roll < 0.36) {                             // bar: slide under
      const n = d > 0.5 && r() < 0.5 ? 3 : d > 0.2 ? 2 : 1;
      const ls = n === 3 ? lanes : others.slice(0, n);
      for (const l of ls) obstacles.push({ type: "bar", lane: l, z });
      tokenLine(ls[0], z - 6, 4);
    } else if (roll < 0.58) {                             // defender stepping across
      const from = pick(lanes);
      let to = from + (r() < 0.5 ? -1 : 1); if (to < -1 || to > 1) to = from - (to - from);
      obstacles.push({ type: "def", lane: from, to: r() < 0.25 ? from : to, z });
      if (d > 0.45 && r() < 0.5) obstacles.push({ type: "cone", lane: lanes.find(l => l !== from && l !== to), z: z + 2 });
      tokenLine(lanes.find(l => l !== from && l !== to) ?? from, z - 12, 5);
    } else if (roll < 0.76) {                             // sliding tackle sweeping across
      const from = r() < 0.5 ? -1 : 1;
      obstacles.push({ type: "tackle", lane: from, to: -from, z });
      tokenLine(0, z - 8, 5, 3, z);
    } else if (roll < 0.86 && z > 160) {                  // goalkeeper zone
      obstacles.push({ type: "keeper", lane: 0, z });
      z += 12;
    } else {                                              // breather with tokens
      tokenLine(free, z - 6, 8, 3);
    }
    if (r() < 0.18 + 0.05 * d) {                          // power-up in the free lane
      items.push({ kind: pick(["x2", "boost", "shield", "x2", "boost"]), lane: free, z: z - gap * 0.5, y: 1.1 });
    }
  }
  obstacles.sort((a, b) => a.z - b.z);
  items.sort((a, b) => a.z - b.z);
  obstacles.forEach((o, i) => { o.id = i; });
  items.forEach((o, i) => { o.id = i; });
  return { seed, obstacles, items, tutorial };
}

// Where a moving obstacle is (lane units), given the runner's state. Used by the sim and the renderer.
// Defenders and tackles start moving when the runner is a set distance away, so every player meets the
// same challenge whatever their speed.
export function obstacleLane(o, dyn, tick) {
  if (o.type === "def") {
    if (dyn.t0 < 0) return o.lane;
    const p = Math.min(1, (tick - dyn.t0) / 22);
    const e = p * p * (3 - 2 * p);
    return o.lane + (o.to - o.lane) * e;
  }
  if (o.type === "tackle") {
    if (dyn.t0 < 0) return o.lane * 1.4;
    const p = Math.min(1, (tick - dyn.t0) / 40);
    return o.lane * 1.4 + (o.to * 1.4 - o.lane * 1.4) * p;
  }
  if (o.type === "keeper") {
    if (dyn.t0 < 0) return 0;
    const p = Math.min(1, (tick - dyn.t0) / 16);
    return dyn.dive * p;
  }
  return o.lane;
}
const TRIGGER = { def: 24, tackle: 19, keeper: 13 };

// ---------- Runner ----------
export function createRun(course) {
  return {
    course, tick: 0, done: false,
    z: 0, x: 0, lane: 0, y: 0, vy: 0,
    slide: 0, skill: 0, skillCd: 0,
    stumble: 0, invuln: 0, boost: 0, multi: 0, shield: 0,
    speed: RUN_SPEED_START,
    score: 0, distPts: 0, tokens: 0, combo: 0, bestCombo: 0, hits: 0, clears: 0, goals: 0,
    oi: 0, ii: 0,                       // next obstacle / item index
    dyn: course.obstacles.map(() => ({ t0: -1, dive: 0, hit: false, done: false })),
    taken: new Uint8Array(course.items.length),
    events: [],
  };
}
export const comboMult = (s) => 1 + Math.min(s.combo, 20) * 0.1;
const scoreMult = (s) => (s.multi > 0 ? 2 : 1);

export function step(s, actions = "") {
  s.events.length = 0;
  if (s.done) return s;
  const ev = s.events;
  // Inputs
  for (const a of actions) {
    if (a === "L" && s.lane > -1) { s.lane--; ev.push({ e: "lane" }); }
    else if (a === "R" && s.lane < 1) { s.lane++; ev.push({ e: "lane" }); }
    else if (a === "J" && s.y <= 0.001) { s.vy = JUMP_V; s.slide = 0; ev.push({ e: "jump" }); }
    else if (a === "S") {
      if (s.y > 0.001) s.vy = Math.min(s.vy, FAST_FALL_V);
      s.slide = SLIDE_TICKS; ev.push({ e: "slide" });
    } else if (a === "K" && s.skillCd === 0) { s.skill = SKILL_TICKS; s.skillCd = SKILL_COOLDOWN; ev.push({ e: "skill" }); }
  }
  // Movement
  const ramp = Math.min(1, s.tick / RAMP_TICKS);
  let speed = RUN_SPEED_START + (RUN_SPEED_END - RUN_SPEED_START) * ramp;
  if (s.boost > 0) speed *= 1.3;
  if (s.stumble > RECOVER_TICKS) speed *= 0.22;
  else if (s.stumble > 0) speed *= 0.22 + 0.78 * (1 - s.stumble / RECOVER_TICKS);
  s.speed = speed;
  const z0 = s.z;
  s.z += speed * DT;
  const tx = s.lane * LANE_W, dx = tx - s.x, mx = LATERAL_SPEED * DT;
  s.x = Math.abs(dx) <= mx ? tx : s.x + Math.sign(dx) * mx;
  if (s.y > 0 || s.vy > 0) {
    s.vy -= GRAVITY * DT; s.y += s.vy * DT;
    if (s.y <= 0) { s.y = 0; s.vy = 0; ev.push({ e: "land" }); }
  }
  // Distance points
  const m = Math.floor(s.z) - Math.floor(z0);
  if (m > 0) { const p = m * POINTS.meter * scoreMult(s); s.score += p; s.distPts += p; }

  // Obstacles: trigger movers, then check the ones we crossed this tick
  const obs = s.course.obstacles;
  while (s.oi < obs.length && obs[s.oi].z < z0 - 2) s.oi++;
  const runnerLane = s.x / LANE_W;
  for (let i = s.oi; i < obs.length; i++) {
    const o = obs[i], dyn = s.dyn[i];
    if (o.z - s.z > 30) break;
    const trig = TRIGGER[o.type];
    if (trig && dyn.t0 < 0 && o.z - s.z <= trig) {
      dyn.t0 = s.tick;
      if (o.type === "keeper") dyn.dive = s.lane;            // keeper reads your lane and dives
      ev.push({ e: "trigger", type: o.type, id: o.id });
    }
    if (dyn.done || o.z > s.z) continue;
    {
      dyn.done = true;
      const ol = obstacleLane(o, dyn, s.tick);
      const same = Math.abs(ol - runnerLane) * LANE_W < LANE_W * LANE_HIT * (o.type === "tackle" ? 0.9 : 0.62);
      let blocked = false, cleared = false, pts = 0, label = "";
      if (o.type === "cone") { if (same) { if (s.y < 0.55) blocked = true; else { cleared = true; pts = POINTS.clear; label = "HURDLE"; } } }
      else if (o.type === "bar") { if (same) { if (s.slide <= 0) blocked = true; else { cleared = true; pts = POINTS.clear; label = "UNDER"; } } }
      else if (o.type === "tackle") {
        const near = Math.abs(ol - runnerLane) < 1.0;
        if (near) { if (s.y < 0.6) blocked = true; else { cleared = true; pts = POINTS.clear; label = "OVER THE TACKLE"; } }
      } else if (o.type === "def") {
        if (same) { if (s.skill > 0) { cleared = true; pts = POINTS.skillBeat; label = "SKILLED HIM"; } else blocked = true; }
        else if (Math.abs(ol - runnerLane) < 1.25 && o.to !== o.lane) { cleared = true; pts = POINTS.nearMiss; label = "DODGE"; }
      } else if (o.type === "keeper") {
        const inDive = Math.abs(dyn.dive - runnerLane) < 0.55;
        if (inDive && s.skill <= 0) blocked = true;
        else { cleared = true; pts = POINTS.goal; label = s.skill > 0 ? "CHIP GOAL" : "GOAL"; s.goals++; }
      }
      if (blocked) {
        if (s.invuln > 0) { /* still recovering: pass through */ }
        else if (s.shield > 0) { s.shield = 0; s.invuln = 40; ev.push({ e: "shieldBreak", type: o.type }); }
        else {
          dyn.hit = true; s.hits++; s.combo = 0; s.stumble = STUMBLE_TICKS; s.invuln = INVULN_TICKS; s.boost = 0;
          ev.push({ e: "hit", type: o.type, id: o.id });
        }
      } else if (cleared) {
        s.combo++; s.clears++; if (s.combo > s.bestCombo) s.bestCombo = s.combo;
        const p = Math.round(pts * comboMult(s) * scoreMult(s));
        s.score += p;
        ev.push({ e: o.type === "keeper" ? "goal" : "clear", type: o.type, id: o.id, pts: p, label });
      }
    }
  }
  // Items
  const its = s.course.items;
  while (s.ii < its.length && its[s.ii].z < z0 - 2) s.ii++;
  for (let i = s.ii; i < its.length; i++) {
    const it = its[i];
    if (it.z > s.z) break;
    if (s.taken[i] || it.z < z0 - 0.5) continue;
    const near = Math.abs(it.lane - runnerLane) < 0.5;
    const head = s.slide > 0 ? 0.9 : s.y + 1.2;
    if (near && Math.abs(it.y - head) < 1.15) {
      s.taken[i] = 1;
      if (it.kind === "token") {
        s.tokens++;
        const p = Math.round(POINTS.token * comboMult(s) * scoreMult(s));
        s.score += p;
        ev.push({ e: "token", id: it.id, pts: p });
      } else {
        if (it.kind === "x2") s.multi = MULTI_TICKS;
        if (it.kind === "boost") s.boost = BOOST_TICKS;
        if (it.kind === "shield") s.shield = SHIELD_TICKS;
        ev.push({ e: "power", kind: it.kind, id: it.id });
      }
    }
  }
  // Timers
  if (s.slide > 0 && s.y <= 0) s.slide--;
  if (s.skill > 0) s.skill--;
  if (s.skillCd > 0) s.skillCd--;
  if (s.stumble > 0) s.stumble--;
  if (s.invuln > 0) s.invuln--;
  if (s.boost > 0) s.boost--;
  if (s.multi > 0) s.multi--;
  if (s.shield > 0) s.shield--;
  s.tick++;
  if (s.tick >= MATCH_TICKS) { s.done = true; ev.push({ e: "end" }); }
  return s;
}

// ---------- Input log ----------
// A run's inputs, as [[tick, "J"], ...] in tick order. The server replays them to get the official score.
export function validateLog(log) {
  if (!Array.isArray(log) || log.length > 2000) return "Too many inputs";
  let last = -1, inSecond = 0, secStart = 0;
  for (const e of log) {
    if (!Array.isArray(e) || e.length !== 2) return "Bad input entry";
    const [t, a] = e;
    if (!Number.isInteger(t) || t < 0 || t >= MATCH_TICKS || t < last) return "Inputs out of order";
    if (typeof a !== "string" || !ACTIONS.includes(a)) return "Unknown input";
    if (t - secStart >= HZ) { secStart = t; inSecond = 0; }
    if (++inSecond > 12) return "Inputs too fast";
    last = t;
  }
  return null;
}
export function summary(s) {
  return {
    score: s.score, distance: Math.floor(s.z), tokens: s.tokens, bestCombo: s.bestCombo,
    hits: s.hits, clears: s.clears, goals: s.goals, ticks: s.tick,
  };
}
export function replay(seed, log, opts = {}) {
  const err = validateLog(log); if (err) throw new Error(err);
  const s = createRun(makeCourse(seed, opts));
  let i = 0;
  while (!s.done) {
    let acts = "";
    while (i < log.length && log[i][0] === s.tick) acts += log[i++][1];
    step(s, acts);
  }
  return summary(s);
}
