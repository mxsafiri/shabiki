// Stadium Rush rules: same seed + same inputs must give the same score everywhere (the server replays runs).
// No database needed.
const test = require("node:test");
const assert = require("node:assert/strict");
const load = () => import("../games/stadium-rush/js/sim/sim.js");

// A simple bot that reacts to the next obstacle, so runs have jumps, slides, skills and lane changes
function botRun(m, seed) {
  const c = m.makeCourse(seed), s = m.createRun(c), log = [];
  while (!s.done) {
    let a = "";
    const i = c.obstacles.findIndex((o, k) => !s.dyn[k].done && o.z > s.z), o = c.obstacles[i];
    if (o) {
      const d = o.z - s.z, ln = Math.round(s.x / m.LANE_W);
      if (o.type === "bar" && d < 6 && s.slide <= 0 && o.lane === ln) a = "S";
      else if ((o.type === "cone" || o.type === "tackle") && d < 4.5 && s.y === 0 && (o.type === "tackle" || o.lane === ln)) a = "J";
      else if ((o.type === "def" || o.type === "keeper") && d < 3 && s.skillCd === 0) a = "K";
      else if (o.type === "def" && d < 12 && Math.round(m.obstacleLane(o, s.dyn[i], s.tick)) === ln) a = ln < 1 ? "R" : "L";
    }
    if (a) log.push([s.tick, a]);
    m.step(s, a);
  }
  return { log, result: m.summary(s) };
}

test("the same seed builds the same course", async () => {
  const m = await load();
  assert.deepEqual(m.makeCourse(42), m.makeCourse(42));
  assert.notDeepEqual(m.makeCourse(42).obstacles, m.makeCourse(43).obstacles);
});

test("a run lasts exactly 90 seconds and ends", async () => {
  const m = await load();
  const r = m.replay(7, []);
  assert.equal(r.ticks, m.MATCH_TICKS);
  assert.ok(r.distance > 500, "runner moved");
});

test("replaying a run's inputs gives the identical score", async () => {
  const m = await load();
  for (const seed of [1, 99, 123456, 4294967295]) {
    const { log, result } = botRun(m, seed);
    assert.ok(log.length > 10);
    assert.deepEqual(m.replay(seed, log), result);
  }
});

test("playing well beats doing nothing", async () => {
  const m = await load();
  const idle = m.replay(555, []), bot = botRun(m, 555).result;
  assert.ok(bot.score > idle.score, `${bot.score} > ${idle.score}`);
  assert.ok(bot.hits < idle.hits);
});

test("every obstacle type and power-up appears in a run's course", async () => {
  const m = await load();
  const c = m.makeCourse(2024, { tutorial: true });
  for (const t of ["cone", "bar", "def", "tackle", "keeper"]) assert.ok(c.obstacles.some(o => o.type === t), t);
  for (const k of ["token", "x2", "boost", "shield"]) assert.ok(c.items.some(o => o.kind === k), k);
});

test("bad input logs are refused", async () => {
  const m = await load();
  assert.throws(() => m.replay(1, [[10, "J"], [5, "J"]]), /order/);
  assert.throws(() => m.replay(1, [[10, "X"]]), /Unknown/);
  assert.throws(() => m.replay(1, [[m.MATCH_TICKS, "J"]]), /order/);
  assert.throws(() => m.replay(1, Array.from({ length: 30 }, (_, i) => [i, "L"])), /too fast/);
  assert.throws(() => m.replay(1, "nope"), /Too many/);
});
