// Run: npm test  (needs DATABASE_URL to a throwaway database; uses the dev SMS provider)
require("../scripts/env");
process.env.SMS_PROVIDER = "dev"; process.env.OTP_DEV_ECHO = "1";
const test = require("node:test");
const assert = require("node:assert");
const http = require("node:http");
const { q, closeDb } = require("../api/_lib/core");

const routes = { "/api/health": "../api/health", "/api/auth/start": "../api/auth/start", "/api/auth/verify": "../api/auth/verify", "/api/auth/logout": "../api/auth/logout", "/api/me": "../api/me", "/api/handles": "../api/handles" };
let server, base;
test.before(async () => {
  server = http.createServer((req, res) => { const r = routes[new URL(req.url, "http://x").pathname]; if (!r) { res.statusCode = 404; return res.end(); } require(r)(req, res); });
  await new Promise(r => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  for (const st of ["delete from otp_codes where phone like '+25571999%'", "delete from sessions where user_id in (select id from users where phone like '+25571999%')", "delete from audit_log where actor_id in (select id from users where phone like '+25571999%')", "delete from fans where handle like 'test_%'", "delete from users where phone like '+25571999%'"]) await q(st);
});
test.after(async () => { server.close(); await closeDb(); });

const call = async (path, { method = "GET", body, cookie, origin } = {}) => {
  const r = await fetch(base + path, { method, headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}), ...(origin ? { Origin: origin } : {}) }, body: body && JSON.stringify(body) });
  return { status: r.status, json: await r.json().catch(() => ({})), cookie: (r.headers.get("set-cookie") || "").split(";")[0] };
};

test("health reaches the database", async () => {
  const r = await call("/api/health"); assert.equal(r.status, 200); assert.equal(r.json.ok, true);
});

test("rejects bad phone numbers", async () => {
  const r = await call("/api/auth/start", { method: "POST", body: { phone: "12345" } }); assert.equal(r.status, 400);
});

test("blocks cross-site POSTs", async () => {
  const r = await call("/api/auth/start", { method: "POST", body: { phone: "0719990001" }, origin: "https://evil.example" }); assert.equal(r.status, 403);
});

test("full fan sign-up: code → session → profile → me → logout", async () => {
  const phone = "0719990002";
  const s = await call("/api/auth/start", { method: "POST", body: { phone } });
  assert.equal(s.status, 200); assert.match(s.json.devCode, /^\d{6}$/); assert.equal(s.json.to, "•••002");

  const wrong = await call("/api/auth/verify", { method: "POST", body: { phone, code: s.json.devCode === "000000" ? "111111" : "000000" } });
  assert.equal(wrong.status, 400);

  const v = await call("/api/auth/verify", { method: "POST", body: { phone, code: s.json.devCode } });
  assert.equal(v.status, 200); assert.equal(v.json.needsProfile, true); assert.match(v.cookie, /^msb_session=/);

  const reuse = await call("/api/auth/verify", { method: "POST", body: { phone, code: s.json.devCode } });
  assert.equal(reuse.status, 400, "a code works once");

  const bad = await call("/api/me", { method: "POST", cookie: v.cookie, body: { handle: "x", team: "yanga" } });
  assert.equal(bad.status, 400);

  const p = await call("/api/me", { method: "POST", cookie: v.cookie, body: { handle: "test_dex", team: "yanga" } });
  assert.equal(p.status, 201); assert.match(p.json.fan.fan_code, /^MSB-[A-Z2-9]{6}$/); assert.equal(p.json.fan.points, 50);

  const avail = await call("/api/handles?h=test_dex"); assert.equal(avail.json.available, false);

  const me = await call("/api/me", { cookie: v.cookie });
  assert.equal(me.json.signedIn, true); assert.equal(me.json.fan.handle, "test_dex"); assert.equal(me.json.phone, "•••002");

  const out = await call("/api/auth/logout", { method: "POST", cookie: v.cookie }); assert.equal(out.status, 200);
  const after = await call("/api/me", { cookie: v.cookie }); assert.equal(after.json.signedIn, false);
});

test("handles are unique", async () => {
  const phone = "0719990003";
  const s = await call("/api/auth/start", { method: "POST", body: { phone } });
  const v = await call("/api/auth/verify", { method: "POST", body: { phone, code: s.json.devCode } });
  const p = await call("/api/me", { method: "POST", cookie: v.cookie, body: { handle: "test_dex", team: "simba" } });
  assert.equal(p.status, 409); assert.equal(p.json.field, "handle");
});

test("rate limits codes per phone", async () => {
  const phone = "0719990004";
  for (let i = 0; i < 3; i++) assert.equal((await call("/api/auth/start", { method: "POST", body: { phone } })).status, 200);
  assert.equal((await call("/api/auth/start", { method: "POST", body: { phone } })).status, 429);
});

test("locks a code after 5 wrong tries", async () => {
  const phone = "0719990005";
  const s = await call("/api/auth/start", { method: "POST", body: { phone } });
  const wrong = s.json.devCode === "000000" ? "111111" : "000000";
  for (let i = 0; i < 5; i++) await call("/api/auth/verify", { method: "POST", body: { phone, code: wrong } });
  const r = await call("/api/auth/verify", { method: "POST", body: { phone, code: s.json.devCode } });
  assert.equal(r.status, 429);
});
