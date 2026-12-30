// The site's real top-fans table and the business invite form. Run: npm test (test usernames start zzq_)
require("../scripts/env");
Object.assign(process.env, { SIGNUPS_MAX_PER_IP_HOUR: "1000" });
const test = require("node:test");
const assert = require("node:assert");
const http = require("node:http");
const { q, closeDb } = require("../api/_lib/core");
const { cleanupHandles } = require("./_db");

let server, base;
test.before(async () => {
  server = http.createServer((req, res) => {
    const p = new URL(req.url, "http://x").pathname;
    if (p.startsWith("/api/rush/")) return require("../api/rush/[action]")(req, res);
    if (p === "/api/auth/password") return require("../api/auth/password")(req, res);
    res.statusCode = 404; res.end();
  });
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  await cleanupHandles("zzq_");
  await q("delete from partner_requests where ip = '10.9.9.9'");
  await q("delete from waitlist where ip = '10.9.9.9'");
});
test.after(async () => { server.close(); await cleanupHandles("zzq_"); await q("delete from partner_requests where ip = '10.9.9.9'"); await q("delete from waitlist where ip = '10.9.9.9'"); await closeDb(); });

const call = async (path, { method = "GET", body, cookie } = {}) => {
  const r = await fetch(base + path, { method, headers: { "Content-Type": "application/json", "X-Real-IP": "10.9.9.9", ...(cookie ? { Cookie: cookie } : {}) }, body: body && JSON.stringify(body) });
  return { status: r.status, json: await r.json().catch(() => ({})), cookie: (r.headers.get("set-cookie") || "").split(";")[0] };
};

test("top fans come from real accounts, with your own rank", async () => {
  const r = await call("/api/auth/password", { method: "POST", body: { mode: "signup", handle: "zzq_top", password: "kariakoo-2027", team: "yanga" } });
  assert.equal(r.status, 201);
  await q("update fans set points = 999999 where handle = 'zzq_top'");
  const guest = (await call("/api/rush/fans")).json;
  assert.equal(guest.rows[0].handle, "zzq_top"); assert.equal(guest.me, null);
  assert.ok(guest.rows.length <= 10);
  const mine = (await call("/api/rush/fans", { cookie: r.cookie })).json;
  assert.equal(mine.me.rank, 1); assert.equal(mine.rows[0].me, true);
});

test("a business can ask for an invite; bad or repeated requests are refused", async () => {
  const ok = await call("/api/rush/partner-request", { method: "POST", body: { name: "Zzq Café", kind: "Restaurant or café", phone: "+255 712 000 111" } });
  assert.equal(ok.status, 200);
  const { rows } = await q("select name, type, phone, status from partner_requests where ip = '10.9.9.9'");
  assert.deepEqual(rows[0], { name: "Zzq Café", type: "Restaurant or café", phone: "+255712000111", status: "new" });
  assert.equal((await call("/api/rush/partner-request", { method: "POST", body: { name: "x" } })).status, 400);
  for (let i = 0; i < 4; i++) await call("/api/rush/partner-request", { method: "POST", body: { name: "Zzq " + i, kind: "Other", phone: "0712000111" } });
  assert.equal((await call("/api/rush/partner-request", { method: "POST", body: { name: "Zzq more", kind: "Other", phone: "0712000111" } })).status, 429);
});

test("mini-game points are saved once per game per day, and capped", async () => {
  const r = await call("/api/auth/password", { method: "POST", body: { mode: "signup", handle: "zzq_games", password: "kariakoo-2027", team: "ke" } });
  const before = (await q("select points from fans where handle = 'zzq_games'")).rows[0].points;
  assert.equal((await call("/api/rush/minigame", { method: "POST", body: { game: "quiz", score: 5 } })).status, 401);
  const quiz = (await call("/api/rush/minigame", { method: "POST", cookie: r.cookie, body: { game: "quiz", score: 99 } })).json;
  assert.equal(quiz.gained, 60); assert.equal(quiz.points, before + 60);
  const again = (await call("/api/rush/minigame", { method: "POST", cookie: r.cookie, body: { game: "quiz", score: 5 } })).json;
  assert.equal(again.gained, 0); assert.equal(again.already, true);
  assert.equal((await call("/api/rush/minigame", { method: "POST", cookie: r.cookie, body: { game: "scramble", score: 1 } })).json.gained, 20);
  assert.equal((await call("/api/rush/minigame", { method: "POST", cookie: r.cookie, body: { game: "memory", score: 10 } })).json.gained, 30);
  assert.equal((await call("/api/rush/minigame", { method: "POST", cookie: r.cookie, body: { game: "bingo", score: 1 } })).status, 400);
  assert.equal((await q("select points from fans where handle = 'zzq_games'")).rows[0].points, before + 110);
});

test("the ticker lists real activity only", async () => {
  const uid = (await q("select user_id from fans where handle = 'zzq_games'")).rows[0].user_id;
  const design = (await q("select id, name from artifact_designs limit 1")).rows[0];
  await q("insert into cards (design_id, rarity, claim_no, owner_id, first_claimer_id, source) values ($1, 'legendary', 999999, $2, $2, 'pack')", [design.id, uid]);
  const items = (await call("/api/rush/activity")).json.items;
  const mine = items.find((i) => i.handle === "zzq_games");
  assert.ok(mine); assert.equal(mine.type, "card"); assert.equal(mine.rarity, "legendary"); assert.equal(mine.what, design.name);
  await q("delete from cards where claim_no = 999999");
});

test("the waitlist saves a phone once", async () => {
  assert.equal((await call("/api/rush/waitlist", { method: "POST", body: { phone: "12" } })).status, 400);
  assert.equal((await call("/api/rush/waitlist", { method: "POST", body: { phone: "+255 700 000 999" } })).status, 200);
  assert.equal((await call("/api/rush/waitlist", { method: "POST", body: { phone: "+255700000999" } })).status, 200);
  assert.equal((await q("select count(*)::int c from waitlist where phone = '+255700000999'")).rows[0].c, 1);
});

test("live counter: a browser ping counts as live and as tapped in, once", async () => {
  await q("delete from visitors where id like 'zzqvisit%'");
  const before = (await call("/api/rush/pulse")).json;
  assert.equal((await call("/api/rush/ping", { method: "POST", body: { vid: "zzqvisit-0001" } })).json.ok, true);
  await call("/api/rush/ping", { method: "POST", body: { vid: "zzqvisit-0001" } });
  assert.equal((await call("/api/rush/ping", { method: "POST", body: { vid: "bad id!" } })).json.ok, false);
  const after = (await call("/api/rush/pulse")).json;
  assert.equal(after.visitors, before.visitors + 1);
  assert.ok(after.live >= 1); assert.equal(typeof after.fans, "number"); assert.equal(typeof after.plays, "number");
  await q("delete from visitors where id like 'zzqvisit%'");
});
