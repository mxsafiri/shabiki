// National Battle matchmaking: equal teams, two nations, up to 4 v 4, no bots. No database needed.
const test = require("node:test");
const assert = require("node:assert/strict");
const load = () => import("../realtime/matchmaker.js");
const P = (id) => ({ id, name: id });

test("four fans from each of two nations start a 4 v 4 at once", async () => {
  const { createMatchmaker } = await load();
  const mm = createMatchmaker({ fillWaitMs: 20000 });
  for (let i = 0; i < 4; i++) { mm.join(P("tz" + i), "tz", 0); mm.join(P("ke" + i), "ke", 0); }
  const rooms = mm.tick(1);
  assert.equal(rooms.length, 1);
  assert.deepEqual(rooms[0].nations.sort(), ["ke", "tz"]);
  assert.equal(rooms[0].teams.tz.length, 4); assert.equal(rooms[0].teams.ke.length, 4);
  assert.deepEqual(mm.counts(), {});
});
test("one nation alone keeps waiting: never matched with bots", async () => {
  const { createMatchmaker } = await load();
  const mm = createMatchmaker({ fillWaitMs: 1000 });
  for (let i = 0; i < 6; i++) mm.join(P("tz" + i), "tz", 0);
  assert.equal(mm.tick(60_000).length, 0);
  assert.deepEqual(mm.counts(), { tz: 6 });
});
test("after the wait, teams start balanced with whoever is there", async () => {
  const { createMatchmaker } = await load();
  const mm = createMatchmaker({ fillWaitMs: 1000 });
  for (let i = 0; i < 3; i++) mm.join(P("ng" + i), "ng", 0);
  for (let i = 0; i < 2; i++) mm.join(P("gh" + i), "gh", 0);
  assert.equal(mm.tick(500).length, 0, "still waiting for full teams");
  const [room] = mm.tick(1500);
  assert.equal(room.teams.ng.length, 2); assert.equal(room.teams.gh.length, 2);
  assert.deepEqual(mm.counts(), { ng: 1 }, "the extra player keeps their place");
});
test("the busiest pair of nations is matched first; leaving the queue works", async () => {
  const { createMatchmaker } = await load();
  const mm = createMatchmaker({ fillWaitMs: 0 });
  mm.join(P("a"), "ug", 0); mm.join(P("b"), "ma", 0); mm.join(P("c"), "ma", 0); mm.join(P("d"), "sn", 0); mm.join(P("e"), "sn", 0);
  mm.leave("a");
  const rooms = mm.tick(10);
  assert.equal(rooms.length, 1);
  assert.deepEqual(rooms[0].nations.sort(), ["ma", "sn"]);
  assert.equal(rooms[0].teams.ma.length, 2);
});
