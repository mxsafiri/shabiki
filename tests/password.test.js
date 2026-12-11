// Username + password accounts: sign up, sign in, wrong passwords, limits. Run: npm test (test usernames start zzt_)
require("../scripts/env");
Object.assign(process.env, { SIGNUPS_MAX_PER_IP_HOUR: "1000" });
const test = require("node:test");
const assert = require("node:assert");
const http = require("node:http");
const { q, closeDb } = require("../api/_lib/core");
const { cleanupHandles } = require("./_db");

const routes = { "/api/auth/password": "../api/auth/password", "/api/auth/logout": "../api/auth/logout", "/api/me": "../api/me", "/api/handles": "../api/handles" };
const PREFIX = "zzt_";
let server, base;
test.before(async () => {
  server = http.createServer((req, res) => { const r = routes[new URL(req.url, "http://x").pathname]; if (!r) { res.statusCode = 404; return res.end(); } require(r)(req, res); });
  await new Promise(r => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  await cleanupHandles(PREFIX);
});
test.after(async () => { server.close(); await cleanupHandles(PREFIX); await closeDb(); });

const call = async (path, { method = "GET", body, cookie, ip = "10.9.9.1" } = {}) => {
  const r = await fetch(base + path, { method, headers: { "Content-Type": "application/json", "X-Real-IP": ip, ...(cookie ? { Cookie: cookie } : {}) }, body: body && JSON.stringify(body) });
  return { status: r.status, json: await r.json().catch(() => ({})), cookie: (r.headers.get("set-cookie") || "").split(";")[0] };
};
const auth = (body, opts) => call("/api/auth/password", { method: "POST", body, ...opts });

test("sign up: account + Fan ID + 50 pts, signed in, no phone needed", async () => {
  const r = await auth({ mode: "signup", handle: "@ZZT_Alice", password: "kariakoo-2027", team: "simba" });
  assert.equal(r.status, 201); assert.ok(r.cookie.startsWith("msb_session="));
  const me = await call("/api/me", { cookie: r.cookie });
  assert.equal(me.json.signedIn, true);
  assert.equal(me.json.fan.handle, "zzt_alice"); assert.equal(me.json.fan.team, "simba"); assert.equal(me.json.fan.points, 50);
  assert.match(me.json.fan.fan_code, /^MSB-[A-Z0-9]{6}$/);
  assert.equal(me.json.phone, null);
  const stored = (await q("select u.password_hash, u.phone from users u join fans f on f.user_id = u.id where f.handle = 'zzt_alice'")).rows[0];
  assert.match(stored.password_hash, /^scrypt\$16384\$8\$1\$/); assert.ok(!stored.password_hash.includes("kariakoo"));
  assert.equal(stored.phone, null);
  assert.equal((await call("/api/handles?h=zzt_alice")).json.available, false);
});

test("sign up: rejects taken usernames, weak passwords, bad usernames and missing teams", async () => {
  const taken = await auth({ mode: "signup", handle: "zzt_alice", password: "another-pass-1", team: "yanga" });
  assert.equal(taken.status, 409); assert.equal(taken.json.field, "handle");
  for (const [body, field] of [
    [{ handle: "zzt_bob", password: "short", team: "yanga" }, "password"],
    [{ handle: "zzt_bob", password: "zzt_bob-rocks", team: "yanga" }, "password"],
    [{ handle: "zzt_bob", password: "aaaaaaaaaa", team: "yanga" }, "password"],
    [{ handle: "zz", password: "good-password-1", team: "yanga" }, "handle"],
    [{ handle: "zzt bob!", password: "good-password-1", team: "yanga" }, "handle"],
    [{ handle: "zzt_bob", password: "good-password-1", team: "arsenal" }, "team"],
  ]) {
    const r = await auth({ mode: "signup", ...body });
    assert.equal(r.status, 400, JSON.stringify(body)); assert.equal(r.json.field, field, JSON.stringify(body));
  }
  assert.equal((await q("select count(*)::int n from fans where handle = 'zzt_bob'")).rows[0].n, 0, "nothing half-created");
});

test("sign in: right password works (any case of username), wrong one doesn't say which part was wrong", async () => {
  const ok = await auth({ mode: "login", handle: "ZZT_Alice", password: "kariakoo-2027" });
  assert.equal(ok.status, 200); assert.ok(ok.cookie.startsWith("msb_session="));
  assert.equal((await call("/api/me", { cookie: ok.cookie })).json.fan.handle, "zzt_alice");
  const badPw = await auth({ mode: "login", handle: "zzt_alice", password: "wrong-password" });
  const noUser = await auth({ mode: "login", handle: "zzt_nobody", password: "wrong-password" });
  assert.equal(badPw.status, 401); assert.equal(noUser.status, 401);
  assert.equal(badPw.json.error, noUser.json.error);
  assert.equal(badPw.cookie, ""); assert.equal(noUser.cookie, "");
  const out = await call("/api/auth/logout", { method: "POST", body: {}, cookie: ok.cookie });
  assert.ok(out.status < 300);
  assert.equal((await call("/api/me", { cookie: ok.cookie })).json.signedIn, false);
});

test("10 wrong passwords lock that username for 15 minutes, even with the right one", async () => {
  await auth({ mode: "signup", handle: "zzt_carol", password: "carol-secret-9", team: "ke" }, { ip: "10.9.9.2" });
  for (let i = 0; i < 10; i++) {
    const r = await auth({ mode: "login", handle: "zzt_carol", password: "guess-" + i }, { ip: `10.9.8.${i}` });
    assert.equal(r.status, 401);
  }
  const locked = await auth({ mode: "login", handle: "zzt_carol", password: "carol-secret-9" }, { ip: "10.9.9.3" });
  assert.equal(locked.status, 429);
});

test("one network: 30 wrong passwords across usernames, then blocked", async () => {
  for (let i = 0; i < 30; i++) await auth({ mode: "login", handle: `zzt_spray${i}`, password: "x-guess-123" }, { ip: "10.9.7.7" });
  const r = await auth({ mode: "login", handle: "zzt_alice", password: "kariakoo-2027" }, { ip: "10.9.7.7" });
  assert.equal(r.status, 429);
  const elsewhere = await auth({ mode: "login", handle: "zzt_alice", password: "kariakoo-2027" }, { ip: "10.9.7.8" });
  assert.equal(elsewhere.status, 200);
});

test("bad mode is refused", async () => {
  assert.equal((await auth({ mode: "reset", handle: "zzt_alice" })).status, 400);
});
