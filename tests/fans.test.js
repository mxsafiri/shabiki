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
});
test.after(async () => { server.close(); await cleanupHandles("zzq_"); await q("delete from partner_requests where ip = '10.9.9.9'"); await closeDb(); });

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
