// Spot Kick rules: who scores, who saves, and when the shootout is over. Shared by the browser and the
// server (which decides online shootouts), so no Three.js here.
export const GOAL_W = 7.32, GOAL_H = 2.44, BALL_R = 0.11;
const HALF = GOAL_W / 2;

/**
 * Where an aimed shot really goes: a little scatter that grows with power, and a skied ball when it's hit
 * far too hard. aim: { tx, ty } where the player aimed, power 0..1, curve -0.6..0.6
 */
export function applyScatter({ tx, ty, power, curve = 0 }, rand = Math.random) {
  const p = Math.max(0.3, Math.min(1, Number(power) || 0.3));
  const err = 0.12 + Math.max(0, p - 0.78) * 1.6;
  const g = () => (rand() + rand() + rand() - 1.5) * err;
  const c = Math.max(-0.6, Math.min(0.6, Number(curve) || 0));
  return {
    tx: Math.max(-8, Math.min(8, (Number(tx) || 0) + g())),
    ty: Math.max(0.12, Math.min(6, (Number(ty) || 0) + g() + (p > 0.92 ? (p - 0.92) * 6 : 0))),
    power: p, curve: c,
  };
}

/**
 * Where the shot ends up and what the keeper does with it.
 * shot: { tx, ty } point where the ball crosses the goal line (metres, x across, y up), power 0..1
 * keeper: { side: -1 | 0 | 1 }, reach 0.8..1.2 (better keepers reach further)
 * → "goal" | "save" | "post" | "wide" | "over"
 */
export function resolveShot({ tx, ty, power = 0.7 }, { side = 0, reach = 1 } = {}) {
  const ax = Math.abs(tx);
  if (ty > GOAL_H + BALL_R + 0.05) return "over";
  if (ax > HALF + BALL_R + 0.05) return "wide";
  if (ax > HALF - BALL_R - 0.04 || ty > GOAL_H - BALL_R - 0.04) return "post";
  if (keeperCovers(tx, ty, side, reach, power)) return "save";
  return "goal";
}

export function keeperCovers(tx, ty, side, reach = 1, power = 0.7) {
  const fast = Math.max(0, power - 0.8) * 1.6;              // a hard-hit shot beats the stretch
  if (side === 0) return Math.abs(tx) < (1.15 - fast * 0.3) * reach && ty < 2.25;
  const along = tx * side;                                  // distance toward the side the keeper went
  if (along < 0.35) return false;                           // dived away from it
  const far = (3.1 - fast) * reach;
  if (along > far) return false;
  if (along > 2.5 && ty > 1.75) return false;               // top corner: out of reach
  return ty < 2.0 - Math.max(0, along - 1.8) * 0.35;
}

// A computer shooter: mostly corners, sometimes down the middle, now and then off target
export function aiShot(rand, { nerves = 0 } = {}) {
  const r = rand();
  let tx, ty;
  if (r < 0.2) { tx = (rand() - 0.5) * 1.6; ty = 0.15 + rand() * 1.9; }
  else { const s = r < 0.6 ? -1 : 1; tx = s * (1.5 + rand() * 1.95); ty = 0.12 + rand() * 2.0; }
  if (rand() < 0.07 + nerves) { if (rand() < 0.5) tx = Math.sign(tx || 1) * (HALF + 0.3 + rand() * 0.8); else ty = GOAL_H + 0.3 + rand() * 0.8; }
  return { tx, ty, power: 0.55 + rand() * 0.4 };
}

// A computer keeper: guesses a side, and reads the shooter a little better as the shootout goes on
export function aiKeeper(rand, shot, { round = 0 } = {}) {
  const read = Math.min(0.45, 0.18 + round * 0.04);
  if (rand() < read) return Math.abs(shot.tx) < 1.1 ? 0 : Math.sign(shot.tx);
  const r = rand(); return r < 0.4 ? -1 : r < 0.62 ? 0 : 1;
}

/** Five kicks each, taken in turn (team 0 first), then sudden death in pairs. */
export function createShootout() {
  const kicks = [[], []];
  const goals = (t) => kicks[t].filter(Boolean).length;
  function next() {                                          // which team kicks now
    return kicks[0].length > kicks[1].length ? 1 : 0;
  }
  function over() {
    const [a, b] = [kicks[0].length, kicks[1].length];
    const [ga, gb] = [goals(0), goals(1)];
    if (a <= 5 && b <= 5) {
      const leftA = 5 - a, leftB = 5 - b;
      if (ga > gb + leftB || gb > ga + leftA) return true;   // can't be caught
      if (a === 5 && b === 5) return ga !== gb;
      return false;
    }
    return a === b && ga !== gb;                             // sudden death: after each pair
  }
  return {
    kicks,
    next,
    record(team, scored) { kicks[team].push(!!scored); },
    goals,
    over,
    winner: () => (over() ? (goals(0) > goals(1) ? 0 : 1) : null),
    round: () => Math.max(kicks[0].length, kicks[1].length),
    suddenDeath: () => kicks[0].length > 5 || (kicks[0].length === 5 && kicks[1].length === 5),
  };
}
