// Mashabiki Match engine. Run: npm test
const test = require("node:test");
const assert = require("node:assert");
const load = () => import("../games/match/src/shared/engine.mjs");

// Plays a whole match with a simple scripted person on team 0
async function play(seed, level = 1) {
  const { createMatch } = await load();
  const m = createMatch({ seed, level, humanTeams: [0] });
  const log = [];
  while (!m.done && m.frame < 60 * 60 * 8) {
    const me = m.players[m.controlled[0]], b = m.ball;
    const tx = b.owner === me.id ? 0 : b.x, tz = b.owner === me.id ? -m.F.hl : b.z;
    const d = Math.hypot(tx - me.x, tz - me.z) || 1;
    const inp = { mx: (tx - me.x) / d, mz: (tz - me.z) / d };
    if (b.owner === me.id && d < 10) { inp.shoot = true; inp.power = 0.7; }
    if (b.owner >= 0 && m.players[b.owner].team === 1 && d < 1.5 && m.frame % 20 === 0) inp.tackle = true;
    for (const e of m.step([inp])) log.push(e.type);
    assert.ok(Number.isFinite(m.ball.x) && Number.isFinite(m.ball.z), "ball stays on the pitch");
    assert.ok(Math.abs(m.ball.x) <= m.F.hw && Math.abs(m.ball.z) <= m.F.hl + 2, "ball inside the boards or the net");
  }
  return { m, log };
}

test("a full match ends at full time with a believable score", async () => {
  const { m, log } = await play("t1");
  assert.equal(m.done, true); assert.equal(m.phase, "full");
  assert.ok(log.includes("pass") && log.includes("shot") && log.includes("tackle"), "passes, shots and tackles happen");
  const goals = m.score[0] + m.score[1];
  assert.ok(goals >= 1 && goals <= 20, `score ${m.score}`);
  assert.equal(log.filter((t) => t === "goal").length, goals, "every goal is counted once");
});

test("same seed and same inputs give the same match", async () => {
  const a = await play("same"), b = await play("same");
  assert.deepEqual(a.m.score, b.m.score); assert.deepEqual(a.m.stats, b.m.stats); assert.equal(a.log.join(), b.log.join());
});

test("the person always controls an outfield player on their own team", async () => {
  const { createMatch } = await load();
  const m = createMatch({ seed: "ctl", humanTeams: [0] });
  for (let i = 0; i < 60 * 60; i++) {
    m.step([{ mx: 0, mz: -1, tackle: i % 45 === 0 }]);
    const p = m.players[m.controlled[0]];
    assert.equal(p.team, 0); assert.notEqual(p.role, "GK");
  }
});
