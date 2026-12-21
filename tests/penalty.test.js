// Spot Kick rules. Run: npm test
const test = require("node:test");
const assert = require("node:assert");
const load = () => import("../games/penalty/src/shared/rules.mjs");

test("shots: goal, save, post, wide and over", async () => {
  const { resolveShot } = await load();
  assert.equal(resolveShot({ tx: 3, ty: 0.5 }, { side: -1 }), "goal");          // keeper went the wrong way
  assert.equal(resolveShot({ tx: 2, ty: 0.6 }, { side: 1 }), "save");
  assert.equal(resolveShot({ tx: 0.2, ty: 1 }, { side: 0 }), "save");
  assert.equal(resolveShot({ tx: 0.2, ty: 1 }, { side: 1 }), "goal");
  assert.equal(resolveShot({ tx: 3.1, ty: 2.1 }, { side: 1 }), "goal");         // top corner beats a good guess
  assert.equal(resolveShot({ tx: 3.62, ty: 1 }, { side: 0 }), "post");
  assert.equal(resolveShot({ tx: 4.5, ty: 1 }, { side: 0 }), "wide");
  assert.equal(resolveShot({ tx: 0, ty: 3 }, { side: 0 }), "over");
});

test("shootout: five each, early finish, then sudden death", async () => {
  const { createShootout } = await load();
  let s = createShootout();
  for (let i = 0; i < 3; i++) { assert.equal(s.next(), 0); s.record(0, true); assert.equal(s.next(), 1); s.record(1, false); }
  assert.equal(s.over(), true, "3-0 after three each can't be caught"); assert.equal(s.winner(), 0);

  s = createShootout();
  for (let i = 0; i < 5; i++) { s.record(0, true); s.record(1, true); }
  assert.equal(s.over(), false); assert.equal(s.suddenDeath(), true);
  s.record(0, false); assert.equal(s.over(), false, "wait for the other kick in the pair");
  s.record(1, true); assert.equal(s.over(), true); assert.equal(s.winner(), 1);

  s = createShootout();
  for (let i = 0; i < 4; i++) { s.record(0, true); s.record(1, true); }
  s.record(0, false);
  assert.equal(s.over(), false, "team 1 still has to kick");
  s.record(1, true); assert.equal(s.winner(), 1);
});
