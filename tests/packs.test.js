// Packs, binder and Fan Credit. Run: npm test (uses test phones +25571998xxxx)
require("../scripts/env");
process.env.SMS_PROVIDER = "dev"; process.env.WHATSAPP_PROVIDER = "dev"; process.env.OTP_DEV_ECHO = "1"; process.env.OTP_MAX_PER_IP_HOUR = "1000";
const test = require("node:test");
const assert = require("node:assert");
const http = require("node:http");
const { q, closeDb } = require("../api/_lib/core");
const { cleanup } = require("./_db");

const routes = { "/api/auth/start": "../api/auth/start", "/api/auth/verify": "../api/auth/verify", "/api/me": "../api/me", "/api/packs/open": "../api/packs/open", "/api/cards": "../api/cards", "/api/credit/collect": "../api/credit/collect" };
const PREFIX = "+25571998";
let server, base;
test.before(async () => {
  server = http.createServer((req, res) => { const r = routes[new URL(req.url, "http://x").pathname]; if (!r) { res.statusCode = 404; return res.end(); } require(r)(req, res); });
  await new Promise(r => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  await cleanup(PREFIX);
});
test.after(async () => { server.close(); await cleanup(PREFIX); await closeDb(); });

const call = async (path, { method = "GET", body, cookie } = {}) => {
  const r = await fetch(base + path, { method, headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) }, body: body && JSON.stringify(body) });
  return { status: r.status, json: await r.json().catch(() => ({})), cookie: (r.headers.get("set-cookie") || "").split(";")[0] };
};
async function signUp(n, handle) {
  const phone = "07199800" + String(n).padStart(2, "0");
  const s = await call("/api/auth/start", { method: "POST", body: { phone } });
  const v = await call("/api/auth/verify", { method: "POST", body: { phone, code: s.json.devCode } });
  if (handle) await call("/api/me", { method: "POST", cookie: v.cookie, body: { handle, team: "yanga" } });
  return v.cookie;
}
const RANK = ["common", "rare", "epic", "legendary"];

test("packs need a signed-in fan with a profile", async () => {
  assert.equal((await call("/api/packs/open", { method: "POST", body: { pack: "free" } })).status, 401);
  const noProfile = await signUp(1);
  assert.equal((await call("/api/packs/open", { method: "POST", cookie: noProfile, body: { pack: "free" } })).status, 409);
});

test("free pack: one a day, card saved with a claim number, points added", async () => {
  const cookie = await signUp(2, "test_free");
  const before = await call("/api/cards", { cookie });
  assert.deepEqual(before.json, { cards: [], freeAvailable: true });

  const r = await call("/api/packs/open", { method: "POST", cookie, body: { pack: "free" } });
  assert.equal(r.status, 200);
  assert.equal(r.json.cards.length, 1);
  const c = r.json.cards[0];
  assert.ok(c.claim_no >= 1); assert.ok(RANK.includes(c.rarity)); assert.equal(c.first_claim, true); assert.equal(c.first_claimer, "test_free"); assert.equal(c.owners, 1);
  assert.equal(r.json.points, 50 + 50); assert.equal(r.json.pendingFc, 0);

  const again = await call("/api/packs/open", { method: "POST", cookie, body: { pack: "free" } });
  assert.equal(again.status, 409);

  const after = await call("/api/cards", { cookie });
  assert.equal(after.json.freeAvailable, false); assert.equal(after.json.cards.length, 1); assert.equal(after.json.cards[0].id, c.id);
});

test("claim numbers count up per design and rarity, never repeat", async () => {
  const cookie = await signUp(3, "test_claims");
  for (let i = 0; i < 4; i++) assert.equal((await call("/api/packs/open", { method: "POST", cookie, body: { pack: "legend" } })).status, 200);
  const { rows } = await q(`select design_id, rarity, count(*)::int n, count(distinct claim_no)::int d, max(claim_no) mx,
      (select next_no from claim_counters cc where cc.design_id = c.design_id and cc.rarity = c.rarity) nxt
    from cards c group by design_id, rarity`);
  for (const r of rows) { assert.equal(r.n, r.d, "no repeated numbers"); assert.ok(r.nxt > r.mx, "counter is past every number handed out"); }
});

test("paid pack in test mode: right card count, guarantee, Fan Credit to collect", async () => {
  const cookie = await signUp(4, "test_paid");
  const r = await call("/api/packs/open", { method: "POST", cookie, body: { pack: "legend" } });
  assert.equal(r.status, 200);
  assert.equal(r.json.cards.length, 5);
  assert.ok(r.json.cards.some(c => RANK.indexOf(c.rarity) >= RANK.indexOf("epic")), "Legend packs hold an Epic or better");
  assert.equal(r.json.pendingFc, 5000); assert.equal(r.json.points, 50 + 250);

  const { rows } = await q("select pack_type, amount_tzs, status, provider from pack_purchases where user_id = (select user_id from fans where handle = 'test_paid')");
  assert.deepEqual(rows, [{ pack_type: "legend", amount_tzs: 5000, status: "paid", provider: "test" }]);

  const col = await call("/api/credit/collect", { method: "POST", cookie });
  assert.equal(col.status, 200); assert.equal(col.json.gained, 5000); assert.equal(col.json.creditFc, 5000); assert.equal(col.json.pendingFc, 0); assert.equal(col.json.points, 300 + 25);
  const twice = await call("/api/credit/collect", { method: "POST", cookie });
  assert.equal(twice.json.gained, 0); assert.equal(twice.json.creditFc, 5000); assert.equal(twice.json.points, 325);
});

test("paid packs are refused when payments are off", async () => {
  const cookie = await signUp(5, "test_off");
  process.env.PAYMENTS = "off";
  try { assert.equal((await call("/api/packs/open", { method: "POST", cookie, body: { pack: "starter" } })).status, 402); }
  finally { delete process.env.PAYMENTS; }
  assert.equal((await call("/api/packs/open", { method: "POST", cookie, body: { pack: "gold" } })).status, 400);
});

test("match tickets: none while the pool is 'soon', never more than the pool holds", async () => {
  const { rollTicket } = require("../api/_lib/cards");
  const cookie = await signUp(6, "test_tix");
  assert.equal((await call("/api/packs/open", { method: "POST", cookie, body: { pack: "free" } })).status, 200);
  const { rows: [p] } = await q("select p.id, p.user_id from pack_purchases p join fans f on f.user_id = p.user_id where f.handle = 'test_tix'");
  const { rows: [was] } = await q("select status, remaining from ticket_pools where id = 'match-1000'");
  try {
    await q("update ticket_pools set status = 'soon' where id = 'match-1000'");
    assert.equal(await rollTicket(p.user_id, "free", p.id, 10000), null, "a pool that isn't live pays nothing");
    await q("update ticket_pools set status = 'live', remaining = 1 where id = 'match-1000'");
    const t = await rollTicket(p.user_id, "free", p.id, 10000);
    assert.match(t.code, /^TIX-[0-9A-F]{4}-[0-9A-F]{4}$/);
    assert.equal(await rollTicket(p.user_id, "free", p.id, 10000), null, "an empty pool pays nothing");
    const g = await call("/api/packs/open");
    assert.equal(g.json.pool.remaining, 0); assert.equal(g.json.pool.total, 1000);
  } finally { await q("update ticket_pools set status = $1, remaining = $2 where id = 'match-1000'", [was.status, was.remaining]); }
});
