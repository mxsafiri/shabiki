// A simple Stadium Rush bot for tests: looks a few metres ahead and dodges, jumps, slides and shoots.
import { createSim } from "../games/stadium-rush/src/shared/sim.mjs";
export function botRun(seed, { lazy = false } = {}) {
  const sim = createSim(seed); const inputs = [];
  while (!sim.state.done) {
    const s = sim.state, acts = [];
    if (!lazy) {
      for (const it of sim.course.items) {
        if (it.d <= s.d) continue; if (it.d > s.d + 9) break;
        const lanes = it.lanes || (it.kind === "defender" ? [s.defenderLane.has(it.id) ? s.defenderLane.get(it.id) : it.lane] : null);
        if (!lanes || !lanes.includes(s.lane)) continue;
        if ((it.kind === "cones" || it.kind === "tackle") && it.d - s.d < 4 && s.y === 0) acts.push("J");
        else if (it.kind === "bar" && it.d - s.d < 3 && s.slide <= 0) acts.push("S");
        else if (it.kind === "defender" && it.d - s.d < 8) { const free = [-1, 0, 1].find((l) => l !== lanes[0] && Math.abs(l - s.lane) === 1); acts.push(free < s.lane ? "L" : "R"); }
      }
      if (s.zone && !s.shotIn.has(s.zone.id) && sim.keeperLane(s.zone, s.frame) !== s.lane) acts.push("K");
    }
    const a = [...new Set(acts)].slice(0, 3);
    a.forEach((x) => inputs.push([s.frame, x]));
    sim.step(a);
  }
  return { summary: sim.summary(), inputs };
}
