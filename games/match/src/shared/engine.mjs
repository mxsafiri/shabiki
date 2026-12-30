// Mashabiki Match: a small-sided football match engine.
// Fixed 60 steps a second, plain arithmetic and a seeded random generator, so the same inputs always
// give the same match. The browser renders from it; an online match can replay it on both sides later.
//
// Coordinates: x across the pitch (touchlines at ±HW), z along it (goal lines at ±HL), y up.
// Team 0 attacks toward z = -HL, team 1 toward z = +HL. The pitch is boarded (cage football):
// the ball bounces off the boards, so there are no throw-ins, corners or offsides.
import { mulberry32, hashSeed } from "../../../stadium-rush/src/shared/rng.mjs";

export const FPS = 60;
export const DT = 1 / FPS;

// Formats. Positions are fractions of the pitch from your own goal: z 0 = own goal line, 1 = opponent's;
// x -1..1 across. "a" is where a player stands when his team has the ball, "d" when defending.
// kick: the player who takes kick-offs and whom you start with. box: keeper box depth and half-width.
// Pitches are smaller than real ones (arcade scale) so a match moves quickly on a phone.
export const FORMATS = {
  4: {
    name: "4-a-side", hw: 10, hl: 18, goalHw: 2.5, goalH: 2.1, minutes: 3, kick: 2, box: [5, 5.5], circle: 3, passMax: 19,
    roles: [
      { role: "GK" },
      { role: "DF", a: [0, 0.38], d: [0, 0.16] },
      { role: "LW", a: [-0.6, 0.74], d: [-0.45, 0.36] },
      { role: "RW", a: [0.6, 0.74], d: [0.45, 0.36] },
    ],
  },
  8: {
    name: "8-a-side", hw: 16, hl: 27, goalHw: 3, goalH: 2.2, minutes: 4, kick: 7, box: [7, 8], circle: 4.5, passMax: 24,
    roles: [
      { role: "GK" },
      { role: "LB", a: [-0.6, 0.36], d: [-0.5, 0.14] },
      { role: "CB", a: [0, 0.3], d: [0, 0.1] },
      { role: "RB", a: [0.6, 0.36], d: [0.5, 0.14] },
      { role: "LM", a: [-0.75, 0.62], d: [-0.6, 0.32] },
      { role: "CM", a: [0, 0.55], d: [0, 0.27] },
      { role: "RM", a: [0.75, 0.62], d: [0.6, 0.32] },
      { role: "ST", a: [0, 0.82], d: [0, 0.44] },
    ],
  },
  11: {
    name: "11-a-side", hw: 23, hl: 38, goalHw: 3.66, goalH: 2.44, minutes: 5, kick: 9, box: [9, 11], circle: 6, passMax: 28,
    roles: [
      { role: "GK" },
      { role: "LB", a: [-0.75, 0.38], d: [-0.62, 0.14] },
      { role: "CB", a: [-0.25, 0.28], d: [-0.22, 0.1] },
      { role: "CB", a: [0.25, 0.28], d: [0.22, 0.1] },
      { role: "RB", a: [0.75, 0.38], d: [0.62, 0.14] },
      { role: "LM", a: [-0.8, 0.63], d: [-0.65, 0.32] },
      { role: "CM", a: [-0.25, 0.52], d: [-0.22, 0.27] },
      { role: "CM", a: [0.25, 0.52], d: [0.22, 0.27] },
      { role: "RM", a: [0.8, 0.63], d: [0.65, 0.32] },
      { role: "ST", a: [-0.2, 0.83], d: [-0.18, 0.44] },
      { role: "ST", a: [0.2, 0.8], d: [0.18, 0.44] },
    ],
  },
};

export const TUNE = {
  run: 6.4, withBall: 5.7, accel: 34, turnSlow: 0.6,
  reach: 0.8,                    // a loose ball this close (and low) can be taken
  dribbleGap: 0.62,              // ball distance in front of the carrier's feet
  passMin: 9, passMax: 19, shotMin: 15, shotMax: 27,
  tackleRange: 1.7, tackleCd: 0.9, tackleStun: 0.5, tackledStun: 0.35,
  friction: 1.25, roll: 1.6, gravity: -9.8, bounce: 0.45, boards: 0.62,
  keeperReach: 1.35, keeperSpeed: 5.2,
  kickoffFreeze: 1.0, goalPause: 2.6,
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const len = (x, z) => Math.sqrt(x * x + z * z);

/**
 * createMatch({ seed, format, level, humanTeams })
 *   level: 0 easy, 1 normal, 2 hard (computer players' speed and decisions)
 *   humanTeams: teams a person controls ([0] solo; [0, 1] for two fans online)
 * step(inputs): inputs[team] = { mx, mz, pass, shoot, power, tackle, sprint } with mx, mz in -1..1
 */
export function createMatch({ seed = "kickoff", format = 4, level = 1, humanTeams = [0] } = {}) {
  const F = FORMATS[format];
  const HW = F.hw, HL = F.hl;
  const rnd = mulberry32(typeof seed === "number" ? seed : hashSeed(String(seed)));
  const aiSpeed = [0.82, 0.95, 1.07][level];
  const aiThink = [26, 18, 12][level];          // frames between a computer carrier's decisions
  const aiTackle = [0.4, 0.58, 0.76][level];

  const players = [];
  for (const team of [0, 1]) F.roles.forEach((r, i) => players.push({
    id: players.length, team, idx: i, role: r.role, x: 0, z: 0, vx: 0, vz: 0, fx: 0, fz: team === 0 ? -1 : 1,
    stun: 0, tackleCd: 0, pickCd: 0, act: null, actT: 0, human: false,
  }));
  const ball = { x: 0, y: 0.11, z: 0, vx: 0, vy: 0, vz: 0, owner: -1, lastTouch: -1, shotBy: -1, shotRoll: -1 };
  const m = {
    F, players, ball, score: [0, 0], frame: 0, t: 0, phase: "kickoff", phaseT: 0, done: false,
    kickTeam: 0, controlled: [-1, -1], events: [], stats: { shots: [0, 0], passes: [0, 0], tackles: [0, 0] },
  };
  for (const t of humanTeams) m.controlled[t] = players.find((p) => p.team === t && p.role !== "GK" && p.idx === F.kick).id;
  const durationFrames = F.minutes * 60 * FPS;
  const emit = (e) => m.events.push(e);
  const dirOf = (team) => (team === 0 ? -1 : 1);                  // attacking direction along z
  const teamOf = (team) => players.filter((p) => p.team === team);
  const keeper = (team) => players.find((p) => p.team === team && p.role === "GK");

  // ---------- Set pieces ----------
  function kickoff(team) {
    m.kickTeam = team;
    for (const p of players) {
      const d = dirOf(p.team), r = F.roles[p.idx];
      if (r.role === "GK") { p.x = 0; p.z = -d * (HL - 0.7); }
      else { p.x = r.d[0] * HW * 0.8; p.z = -d * (HL * (1 - r.d[1] * 2) * 0.9 + 1.2); }
      p.vx = p.vz = 0; p.fx = 0; p.fz = d; p.stun = 0; p.act = null; p.pickCd = 0;
    }
    // The kicking team's forward stands on the ball
    const k = players.find((p) => p.team === team && p.idx === F.kick);
    k.x = 0; k.z = -dirOf(team) * 0.5;
    Object.assign(ball, { x: 0, y: 0.11, z: 0, vx: 0, vy: 0, vz: 0, owner: k.id, lastTouch: k.id, shotBy: -1, shotRoll: -1 });
    for (const t of [0, 1]) if (m.controlled[t] >= 0) m.controlled[t] = team === t ? k.id : nearestTo(t, 0, 0, true).id;
    m.phase = "kickoff"; m.phaseT = 0;
  }

  function nearestTo(team, x, z, outfield = false, except = -1) {
    let best = null, bd = 1e9;
    for (const p of players) {
      if (p.team !== team || p.id === except || (outfield && p.role === "GK")) continue;
      const d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  // ---------- Ball actions ----------
  function release(p) { ball.owner = -1; p.pickCd = 0.3; ball.lastTouch = p.id; }

  function kickBall(p, vx, vz, vy) {
    release(p); p.act = "kick"; p.actT = 0;
    ball.vx = vx; ball.vz = vz; ball.vy = vy; ball.y = Math.max(ball.y, 0.11);
  }

  function pass(p, dirX, dirZ) {
    // Best teammate roughly where the player is facing (or pushing the stick)
    let fx = dirX, fz = dirZ; const fl = len(fx, fz);
    if (fl < 0.2) { fx = p.fx; fz = p.fz; } else { fx /= fl; fz /= fl; }
    let best = null, bs = -1e9;
    for (const q of players) {
      if (q.team !== p.team || q.id === p.id) continue;
      const dx = q.x - p.x, dz = q.z - p.z, d = len(dx, dz) || 1;
      const dot = (dx * fx + dz * fz) / d;
      // Open teammates score higher: nearest opponent to the passing lane's end
      const opp = nearestTo(1 - p.team, q.x, q.z);
      const open = Math.min(6, len(opp.x - q.x, opp.z - q.z));
      const s = dot * 3 - d * 0.06 + open * 0.25 - (q.role === "GK" ? 2.5 : 0);
      if (s > bs) { bs = s; best = q; }
    }
    if (!best) return;
    const dx0 = best.x - p.x, dz0 = best.z - p.z, d0 = len(dx0, dz0) || 1;
    const speed = clamp(d0 * 1.25 + 7, TUNE.passMin, F.passMax);
    const lead = d0 / speed;                                       // aim where the teammate is running
    const tx = best.x + best.vx * lead * 0.8, tz = best.z + best.vz * lead * 0.8;
    const dx = tx - p.x, dz = tz - p.z, d = len(dx, dz) || 1;
    // Long balls go in the air (over players' heads), short ones along the ground
    kickBall(p, (dx / d) * speed, (dz / d) * speed, d > 14 ? Math.min(7.5, 1 + (d - 14) * 0.35) : 0.4);
    m.stats.passes[p.team]++;
    emit({ type: "pass", id: p.id, to: best.id });
    if (m.controlled[p.team] >= 0) m.controlled[p.team] = best.role === "GK" ? m.controlled[p.team] : best.id;
  }

  function shoot(p, power, aimX) {
    // Aim at the opponent's goal; aimX -1..1 picks a side, power 0..1 trades accuracy for pace
    const d = dirOf(p.team), gz = d * HL;
    const dist = len(p.x, gz - p.z);
    const wobble = (rnd() - 0.5) * (0.6 + dist * 0.09 + power * 1.4);
    const tx = clamp(aimX * (F.goalHw - 0.45) + wobble, -F.goalHw - 1.2, F.goalHw + 1.2);
    const dx = tx - p.x, dz = gz - p.z, dl = len(dx, dz) || 1;
    const speed = TUNE.shotMin + (TUNE.shotMax - TUNE.shotMin) * power;
    const lift = 0.8 + power * 3.2 + (rnd() - 0.5) * 1.2 + dist * 0.06;
    kickBall(p, (dx / dl) * speed, (dz / dl) * speed, lift);
    ball.shotBy = p.id; ball.shotRoll = rnd();
    m.stats.shots[p.team]++;
    emit({ type: "shot", id: p.id, power });
  }

  function tackle(p) {
    if (p.tackleCd > 0 || p.stun > 0 || ball.owner < 0) return;
    const c = players[ball.owner];
    if (c.team === p.team) return;
    p.tackleCd = TUNE.tackleCd; p.act = "tackle"; p.actT = 0;
    const d = len(c.x - p.x, c.z - p.z);
    m.stats.tackles[p.team]++;
    if (d > TUNE.tackleRange) { p.stun = TUNE.tackleStun * 0.6; emit({ type: "lunge", id: p.id }); return; }
    const chance = p.human ? 0.62 : aiTackle;
    if (rnd() < chance) {
      c.stun = TUNE.tackledStun; c.act = "stumble"; c.actT = 0;
      release(c);
      // Ball pops loose toward the tackler's side
      const dx = p.x - c.x, dz = p.z - c.z, dl = len(dx, dz) || 1;
      ball.vx = (dx / dl) * 3 + c.vx * 0.3; ball.vz = (dz / dl) * 3 + c.vz * 0.3; ball.vy = 1;
      ball.lastTouch = p.id; p.pickCd = 0;
      emit({ type: "tackle", id: p.id, on: c.id, won: true });
    } else {
      p.stun = TUNE.tackleStun; emit({ type: "tackle", id: p.id, on: c.id, won: false });
    }
  }

  // ---------- Movement ----------
  function steer(p, tx, tz, speedMul = 1) {
    const dx = tx - p.x, dz = tz - p.z, d = len(dx, dz);
    const vmax = (ball.owner === p.id ? TUNE.withBall : TUNE.run) * speedMul;
    const want = d < 0.3 ? 0 : Math.min(vmax, d * 4);
    const wx = d > 0.001 ? (dx / d) * want : 0, wz = d > 0.001 ? (dz / d) * want : 0;
    accelerate(p, wx, wz);
  }
  function accelerate(p, wx, wz) {
    const ax = wx - p.vx, az = wz - p.vz, al = len(ax, az), step = TUNE.accel * DT;
    if (al <= step) { p.vx = wx; p.vz = wz; } else { p.vx += (ax / al) * step; p.vz += (az / al) * step; }
  }

  // ---------- Computer players ----------
  function homeSpot(p) {
    const r = F.roles[p.idx], d = dirOf(p.team);
    const attacking = ball.owner >= 0 ? players[ball.owner].team === p.team : (ball.lastTouch >= 0 && players[ball.lastTouch].team === p.team);
    const f = attacking ? r.a : r.d;
    // Shape slides with the ball, across and along
    const bx = clamp(ball.x, -HW, HW), bz = clamp(ball.z * d, -HL, HL);       // ball z in this team's frame
    const x = clamp(f[0] * HW * 0.85 + bx * 0.35, -HW + 1, HW - 1);
    const zFrame = -HL + f[1] * 2 * HL + (bz + HL * 0.1) * 0.3;
    return { x, z: clamp(zFrame, -HL + 2, HL - 2) * d };
  }

  function aiOutfield(p) {
    const team = p.team, d = dirOf(team);
    if (ball.owner === p.id) return aiCarrier(p);
    const carrier = ball.owner >= 0 ? players[ball.owner] : null;
    if (!carrier) {
      // Loose ball: the nearest two of each team go for it, predicting where it rolls
      const lead = 0.25;
      const bx = ball.x + ball.vx * lead, bz = ball.z + ball.vz * lead;
      const mates = teamOf(team).filter((q) => q.role !== "GK" && !q.human)
        .sort((a, b) => len(a.x - bx, a.z - bz) - len(b.x - bx, b.z - bz));
      if (mates[0] === p) return steer(p, bx, bz, aiSpeed);
      const h = homeSpot(p); return steer(p, h.x, h.z, aiSpeed);
    }
    if (carrier.team === team) {
      // Support: find space toward goal
      const h = homeSpot(p); return steer(p, h.x, h.z, aiSpeed);
    }
    // Defending: the nearest presses the carrier, the next covers the lane to goal
    const presser = nearestTo(team, carrier.x, carrier.z, true, m.controlled[team]);
    if (presser === p) {
      const gap = len(carrier.x - p.x, carrier.z - p.z);
      if (gap < 1.25 && p.tackleCd <= 0 && (m.frame + p.id * 7) % 20 === 0) tackle(p);
      // Stand between the carrier and our goal
      const gz = -d * HL;
      const tx = carrier.x + (0 - carrier.x) * 0.12, tz = carrier.z + (gz - carrier.z) * 0.06;
      return steer(p, tx, tz, aiSpeed * 1.04);
    }
    const h = homeSpot(p);
    return steer(p, h.x * 0.8 + carrier.x * 0.2, h.z, aiSpeed);
  }

  function aiCarrier(p) {
    const team = p.team, d = dirOf(team), gz = d * HL;
    const toGoal = Math.abs(gz - p.z);
    const opp = nearestTo(1 - team, p.x + p.fx, p.z + p.fz);
    const pressure = len(opp.x - p.x, opp.z - p.z);
    if ((m.frame + p.id * 5) % aiThink === 0) {
      const angle = Math.abs(p.x) / (toGoal + 1);                  // tight angles make poor shots
      if ((toGoal < 9 && angle < 0.9 && rnd() < 0.55) || (toGoal < 14 && pressure > 2.4 && angle < 0.5 && rnd() < 0.12)) return shoot(p, 0.5 + rnd() * 0.45, (rnd() - 0.5) * 1.8);
      if (pressure < 1.8 && rnd() < 0.7) return pass(p, 0, d);
      if (rnd() < 0.12) return pass(p, 0, d);
    }
    // Dribble toward goal, swerving away from the nearest opponent
    const ax = opp.x - p.x, az = opp.z - p.z, al = len(ax, az) || 1;
    const away = pressure < 3.5 ? (3.5 - pressure) * 0.9 : 0;
    const tx = clamp(p.x * 0.7 - (ax / al) * away * 2, -HW + 1.5, HW - 1.5);
    steer(p, tx, p.z + d * 6 - (az / al) * away, aiSpeed);
  }

  function aiKeeper(p) {
    const d = dirOf(p.team), lineZ = -d * (HL - 0.6);
    if (ball.owner === p.id) {
      p.holdT = (p.holdT || 0) + DT;
      steer(p, p.x, lineZ + d * 1.5, 0.5);
      if (p.holdT > 1.0) { p.holdT = 0; pass(p, (rnd() - 0.5) * 2, d); }
      return;
    }
    p.holdT = 0;
    // Track the ball across the goal, step out when it comes close
    const bz = Math.abs(ball.z - lineZ);
    const out = clamp((14 - bz) * 0.12, 0, 1.6);
    const tx = clamp(ball.x * (0.35 + out * 0.15), -F.goalHw + 0.4, F.goalHw - 0.4);
    const k = Math.max(0, out);
    p.x += clamp(tx - p.x, -TUNE.keeperSpeed * DT, TUNE.keeperSpeed * DT);
    p.z += clamp(lineZ + d * k - p.z, -TUNE.keeperSpeed * DT, TUNE.keeperSpeed * DT);
    p.vx = p.vz = 0; p.fx = 0; p.fz = d;
    // A loose ball in the box: go and claim it
    if (ball.owner < 0 && Math.abs(ball.z - lineZ) < 3.2 && Math.abs(ball.x) < F.goalHw + 2 && len(ball.vx, ball.vz) < 7) {
      p.x += clamp(ball.x - p.x, -TUNE.keeperSpeed * DT, TUNE.keeperSpeed * DT);
      p.z += clamp(ball.z - p.z, -TUNE.keeperSpeed * DT, TUNE.keeperSpeed * DT);
    }
  }

  // Shots: decide once per shot whether the keeper saves it, when the ball reaches him
  function keeperSave(k) {
    const d = dirOf(k.team);
    if (ball.owner >= 0 || ball.shotBy < 0 || players[ball.shotBy].team === k.team) return;
    if ((ball.vz * -d) <= 0) return;                                     // not heading at this goal
    if (Math.abs(ball.z - k.z) > 0.9) return;
    const lateral = Math.abs(ball.x - k.x);
    if (lateral > TUNE.keeperReach + 0.4 || ball.y > F.goalH + 0.3) return;
    const speed = len(ball.vx, ball.vz);
    const chance = clamp(1.22 - speed * 0.02 - lateral * 0.28 - (ball.y > 1.5 ? 0.1 : 0) + (level - 1) * 0.05, 0.2, 0.94);
    const saved = ball.shotRoll < chance;
    emit({ type: "dive", id: k.id, side: Math.sign(ball.x - k.x) || 1, saved });
    k.act = "dive"; k.actT = 0; k.diveSide = Math.sign(ball.x - k.x) || 1;
    if (saved) {
      if (speed < 21 && lateral < 1.0) {                                 // caught
        Object.assign(ball, { vx: 0, vy: 0, vz: 0, owner: k.id, lastTouch: k.id, shotBy: -1 });
        emit({ type: "save", id: k.id, caught: true });
      } else {                                                           // parried away
        ball.vz = -ball.vz * 0.3; ball.vx = (Math.sign(ball.x - k.x) || 1) * 7; ball.vy = 2.5; ball.lastTouch = k.id; ball.shotBy = -1;   // pushed wide
        emit({ type: "save", id: k.id, caught: false });
      }
    } else ball.shotBy = -1;                                             // beaten: no second chance
  }

  // ---------- Human control ----------
  function human(p, inp) {
    if (!inp) inp = {};
    const mx = clamp(inp.mx || 0, -1, 1), mz = clamp(inp.mz || 0, -1, 1);
    const ml = len(mx, mz), sp = (ball.owner === p.id ? TUNE.withBall : TUNE.run) * (inp.sprint ? 1.18 : 1);
    if (ml > 0.15) accelerate(p, (mx / Math.max(1, ml)) * sp, (mz / Math.max(1, ml)) * sp);
    else accelerate(p, 0, 0);
    if (ball.owner === p.id) {
      if (inp.shoot) return shoot(p, clamp(inp.power ?? 0.6, 0, 1), mx);
      if (inp.pass) return pass(p, mx, mz);
    } else if (inp.switch) switchPlayer(p.team);
    else if (inp.tackle) {
      const c = ball.owner >= 0 ? players[ball.owner] : null;
      if (c && c.team !== p.team && len(c.x - p.x, c.z - p.z) < TUNE.tackleRange + 0.6) tackle(p);
      else switchPlayer(p.team);
    }
  }
  function switchPlayer(team) {
    const cur = m.controlled[team];
    const n = nearestTo(team, ball.x, ball.z, true, cur);
    if (n) { m.controlled[team] = n.id; emit({ type: "switch", team, id: n.id }); }
  }

  // ---------- Ball physics ----------
  function ballStep() {
    if (ball.owner >= 0) {
      const p = players[ball.owner];
      const sp = len(p.vx, p.vz);
      const fx = sp > 0.5 ? p.vx / sp : p.fx, fz = sp > 0.5 ? p.vz / sp : p.fz;
      // The ball rolls a touch ahead of the carrier, pulsing with his stride
      const pulse = 1 + 0.25 * ((m.frame % 24) / 24);
      ball.x = clamp(p.x + fx * TUNE.dribbleGap * pulse, -HW + 0.11, HW - 0.11);
      ball.z = clamp(p.z + fz * TUNE.dribbleGap * pulse, -HL + 0.11, HL - 0.11); ball.y = 0.11;
      ball.vx = p.vx; ball.vz = p.vz; ball.vy = 0;
      return;
    }
    ball.vy += TUNE.gravity * DT;
    ball.x += ball.vx * DT; ball.y += ball.vy * DT; ball.z += ball.vz * DT;
    if (ball.y <= 0.11) {
      ball.y = 0.11;
      if (ball.vy < -1.2) ball.vy = -ball.vy * TUNE.bounce; else ball.vy = 0;
      // Rolling: drag plus rolling resistance
      const s = len(ball.vx, ball.vz);
      if (s > 0) {
        const ns = Math.max(0, s - (s * TUNE.friction + TUNE.roll) * DT);
        ball.vx *= ns / s; ball.vz *= ns / s;
      }
    }
    // Side boards
    if (ball.x > HW - 0.11) { ball.x = HW - 0.11; ball.vx = -Math.abs(ball.vx) * TUNE.boards; emit({ type: "board" }); }
    if (ball.x < -HW + 0.11) { ball.x = -HW + 0.11; ball.vx = Math.abs(ball.vx) * TUNE.boards; emit({ type: "board" }); }
    // End lines: a goal, the frame, or the boards
    for (const s of [-1, 1]) {
      const line = s * HL;
      if ((s < 0 && ball.z < line) || (s > 0 && ball.z > line)) {
        const inMouth = Math.abs(ball.x) < F.goalHw - 0.11 && ball.y < F.goalH - 0.11;
        if (inMouth) {
          const scorer = s < 0 ? 0 : 1;                                    // team 0 scores at z = -HL
          m.score[scorer]++;
          emit({ type: "goal", team: scorer, by: ball.lastTouch });
          m.phase = "goal"; m.phaseT = 0; m.lastGoal = { team: scorer, by: ball.lastTouch };
          ball.vx *= 0.2; ball.vz = s * 1.5; ball.vy = 0; ball.z = line + s * 0.6;
          return;
        }
        const nearPost = Math.abs(Math.abs(ball.x) - F.goalHw) < 0.25 && ball.y < F.goalH;
        if (nearPost) emit({ type: "post" });
        ball.z = line - s * 0.11; ball.vz = -ball.vz * TUNE.boards; ball.shotBy = -1;
        emit({ type: "board" });
      }
    }
  }

  function pickups() {
    if (ball.owner >= 0 || ball.y > 0.9) return;
    let best = null, bd = TUNE.reach;
    for (const p of players) {
      if (p.stun > 0 || p.pickCd > 0) continue;
      const r = p.role === "GK" ? TUNE.reach + 0.35 : TUNE.reach;
      const d = len(ball.x - p.x, ball.z - p.z);
      if (d < r && d < bd + (p.role === "GK" ? 0.35 : 0)) { bd = d; best = p; }
    }
    if (!best) return;
    // A keeper can only handle it inside his box
    if (best.role === "GK") {
      const d = dirOf(best.team), boxZ = -d * HL;
      if (Math.abs(ball.z - boxZ) > F.box[0] || Math.abs(ball.x) > F.box[1]) return;
    }
    const prevTeam = ball.lastTouch >= 0 ? players[ball.lastTouch].team : -1;
    ball.owner = best.id; ball.lastTouch = best.id; ball.shotBy = -1;
    emit({ type: "control", id: best.id });
    // Human side: control jumps to whoever has the ball
    if (m.controlled[best.team] >= 0 && best.role !== "GK") m.controlled[best.team] = best.id;
    if (prevTeam !== best.team && m.controlled[1 - best.team] >= 0) {
      const n = nearestTo(1 - best.team, ball.x, ball.z, true);
      m.controlled[1 - best.team] = n.id;
    }
  }

  // Players don't stand inside each other
  function separate() {
    for (let i = 0; i < players.length; i++) for (let j = i + 1; j < players.length; j++) {
      const a = players[i], b = players[j];
      const dx = b.x - a.x, dz = b.z - a.z, d = len(dx, dz);
      if (d > 0 && d < 0.7) { const push = (0.7 - d) / 2; a.x -= (dx / d) * push; a.z -= (dz / d) * push; b.x += (dx / d) * push; b.z += (dz / d) * push; }
    }
  }

  // ---------- Step ----------
  function step(inputs = []) {
    if (m.done) return [];
    m.events = [];
    m.frame++; m.phaseT += DT;
    if (m.phase === "goal") {
      // The ball settles in the net; no more scoring until the restart
      ball.x += ball.vx * DT; ball.z += ball.vz * DT; ball.vx *= 0.9; ball.vz *= 0.9; ball.y = Math.max(0.11, ball.y - DT);
      for (const p of players) { accelerate(p, 0, 0); p.x += p.vx * DT; p.z += p.vz * DT; }
      if (m.phaseT >= TUNE.goalPause) kickoff(1 - m.lastGoal.team);
      return m.events;
    }
    if (m.phase === "kickoff") { if (m.phaseT >= TUNE.kickoffFreeze) { m.phase = "play"; m.phaseT = 0; emit({ type: "whistle" }); } else return m.events; }

    m.t += DT;
    for (const p of players) {
      p.human = m.controlled[p.team] === p.id;
      p.stun = Math.max(0, p.stun - DT); p.tackleCd = Math.max(0, p.tackleCd - DT); p.pickCd = Math.max(0, p.pickCd - DT);
      if (p.act) { p.actT += DT; if (p.actT > 0.9) p.act = null; }
      if (p.stun > 0) { accelerate(p, p.vx * 0.5, p.vz * 0.5); }
      else if (p.human) human(p, inputs[p.team]);
      else if (p.role === "GK") aiKeeper(p);
      else aiOutfield(p);
      if (p.role !== "GK") {
        p.x = clamp(p.x + p.vx * DT, -HW + 0.3, HW - 0.3);
        p.z = clamp(p.z + p.vz * DT, -HL + 0.3, HL - 0.3);
      }
      const sp = len(p.vx, p.vz);
      if (sp > 0.4) { p.fx = p.vx / sp; p.fz = p.vz / sp; }
    }
    separate();
    for (const t of [0, 1]) keeperSave(keeper(t));
    ballStep();
    if (m.phase === "play") pickups();

    if (m.frame >= durationFrames + 0 && m.phase === "play" && m.t >= F.minutes * 60) {
      m.done = true; m.phase = "full"; emit({ type: "fulltime", score: m.score.slice() });
    }
    return m.events;
  }

  kickoff(0);
  m.step = step;
  m.timeLeft = () => Math.max(0, F.minutes * 60 - m.t);
  m.switchPlayer = switchPlayer;
  return m;
}
