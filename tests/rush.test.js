// Stadium Rush API: verified solo runs, Fan Credit rules, national battle matchmaking and results.
// Run: npm test (test usernames start zzr_)
require("../scripts/env");
Object.assign(process.env, { SIGNUPS_MAX_PER_IP_HOUR: "1000" });
const test = require("node:test");
const assert = require("node:assert");
const http = require("node:http");
const { q, closeDb } = require("../api/_lib/core");
const { cleanupHandles } = require("./_db");

const routes = { "/api/auth/password": "../api/auth/password" };
const PREFIX = "zzr_";
let server, base, bot;
test.before(async () => {
  bot = (await import("./_rushbot.mjs")).botRun;
  server = http.createServer((req, res) => {
    const p = new URL(req.url, "http://x").pathname;
    if (p.startsWith("/api/rush/")) return require("../api/rush/[action]")(req, res);
    const r = routes[p]; if (!r) { res.statusCode = 404; return res.end(); } require(r)(req, res);
  });
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  await cleanup();
});
async function cleanup() {
  const ids = (await q("select user_id from fans where handle like 'zzr\\_%'")).rows.map((r) => r.user_id);
  if (ids.length) {
    await q("delete from rush_matches where id in (select match_id from rush_match_players where user_id = any($1::uuid[]))", [ids]);
    await q("delete from rush_queue where user_id = any($1::uuid[])", [ids]);
  }
  await cleanupHandles(PREFIX);
}
test.after(async () => { server.close(); await cleanup(); await closeDb(); });

const call = async (path, { method = "GET", body, cookie } = {}) => {
  const r = await fetch(base + path, { method, headers: { "Content-Type": "application/json", "X-Real-IP": "10.7.7.7", ...(cookie ? { Cookie: cookie } : {}) }, body: body && JSON.stringify(body) });
  return { status: r.status, json: await r.json().catch(() => ({})), cookie: (r.headers.get("set-cookie") || "").split(";")[0] };
};
const post = (path, body, cookie) => call(path, { method: "POST", body, cookie });
async function signUp(handle, team) {
  const r = await post("/api/auth/password", { mode: "signup", handle, password: "kariakoo-2027", team });
  assert.equal(r.status, 201, JSON.stringify(r.json)); return r.cookie;
}
const userId = async (handle) => (await q("select user_id from fans where handle = $1", [handle])).rows[0].user_id;
const backdateRun = (runId, sec = 95) => q("update rush_runs set started_at = now() - make_interval(secs => $2) where id = $1", [runId, sec]);
const pending = async (handle) => (await q("select pending_fc from fans where handle = $1", [handle])).rows[0].pending_fc;

test("guests can read boards but cannot start verified runs", async () => {
  const me = await call("/api/rush/me");
  assert.equal(me.status, 200); assert.equal(me.json.signedIn, false); assert.ok(me.json.nations.includes("tz"));
  assert.equal((await post("/api/rush/start", { nation: "tz" })).status, 401);
  const b = await call("/api/rush/board?kind=nations&period=week");
  assert.equal(b.status, 200); assert.equal(b.json.rows.length, 10);
});

test("solo run: score comes from the server replay, too-fast and tampered runs are refused", async () => {
  const cookie = await signUp("zzr_solo", "tz");
  assert.equal((await post("/api/rush/start", { nation: "xx" }, cookie)).status, 400);

  // Submitting before 90 seconds have passed is rejected
  let s = await post("/api/rush/start", { nation: "tz" }, cookie);
  assert.equal(s.status, 200); assert.match(s.json.seed, /^[0-9a-f]{12}$/);
  const fast = await post("/api/rush/finish", { runId: s.json.runId, inputs: [] }, cookie);
  assert.equal(fast.status, 422); assert.equal(fast.json.reason, "too_fast");

  // A tampered input log is rejected
  s = await post("/api/rush/start", { nation: "tz" }, cookie); await backdateRun(s.json.runId);
  const bad = await post("/api/rush/finish", { runId: s.json.runId, inputs: [[10, "X"]] }, cookie);
  assert.equal(bad.status, 422); assert.equal(bad.json.reason, "bad_inputs");

  // A real run: the server's score equals the game's score for the same inputs
  s = await post("/api/rush/start", { nation: "tz" }, cookie); await backdateRun(s.json.runId);
  const run = bot(s.json.seed);
  assert.ok(run.summary.score >= 4000, "the test bot should reach the daily target");
  const ok = await post("/api/rush/finish", { runId: s.json.runId, inputs: run.inputs }, cookie);
  assert.equal(ok.status, 200, JSON.stringify(ok.json));
  assert.deepEqual(ok.json.summary, run.summary);
  assert.equal(ok.json.best, run.summary.score); assert.equal(ok.json.newBest, true);
  const ids = ok.json.rewards.map((r) => r.policy);
  if (run.summary.score >= 4000) assert.ok(ids.includes("daily_target"));
  assert.ok(!ids.includes("personal_best"), "first ever run is not a personal-best reward");
  const fc = ok.json.rewards.reduce((n, r) => n + r.fc, 0);
  assert.equal(await pending("zzr_solo"), fc);

  // The same run cannot be submitted twice
  assert.equal((await post("/api/rush/finish", { runId: s.json.runId, inputs: run.inputs }, cookie)).status, 409);

  // Daily target pays once a day only
  s = await post("/api/rush/start", { nation: "tz" }, cookie); await backdateRun(s.json.runId);
  const again = await post("/api/rush/finish", { runId: s.json.runId, inputs: bot(s.json.seed).inputs }, cookie);
  assert.equal(again.status, 200);
  assert.ok(!again.json.rewards.some((r) => r.policy === "daily_target"));
  const audit = await q("select policy, n, fc from rush_rewards where user_id = $1 order by id", [await userId("zzr_solo")]);
  assert.equal(audit.rows.filter((r) => r.policy === "daily_target").length, run.summary.score >= 4000 ? 1 : 0);

  const me = await call("/api/rush/me", { cookie });
  assert.equal(me.json.nation, "tz"); assert.equal(me.json.runs, 2); assert.ok(me.json.best >= run.summary.score);
  const board = await call("/api/rush/board?kind=players&period=day");
  assert.ok(board.json.rows.some((r) => r.handle === "zzr_solo"));
});

test("national battle: matchmaking, shared seed, live positions, verified team scores and win rewards", async () => {
  const a = await signUp("zzr_tz1", "tz"), b = await signUp("zzr_ke1", "ke");
  // Clear any stale queue from other runs of the test
  await q("delete from rush_queue where match_id is null");
  let qa = await post("/api/rush/queue", { nation: "tz" }, a);
  assert.equal(qa.status, 200); assert.equal(qa.json.state, "waiting");
  let qb = await post("/api/rush/queue", { nation: "ke" }, b);
  assert.equal(qb.json.state, "forming"); assert.equal(qb.json.opponents.nation, "tz");
  // 1 v 1 forms once the first fan has waited 20 seconds
  await q("update rush_queue set joined_at = now() - interval '25 seconds' where user_id = $1", [await userId("zzr_tz1")]);
  qb = await post("/api/rush/queue", { nation: "ke" }, b);
  assert.equal(qb.json.state, "matched", JSON.stringify(qb.json));
  qa = await post("/api/rush/queue", { nation: "tz" }, a);
  assert.equal(qa.json.state, "matched"); assert.equal(qa.json.matchId, qb.json.matchId);
  const m = qa.json.match;
  assert.equal(m.a, "tz"); assert.equal(m.b, "ke"); assert.equal(m.size, 1); assert.equal(m.seed, qb.json.match.seed);
  assert.ok(m.startsAt > m.serverNow); assert.equal(m.endsAt - m.startsAt, 90000);

  // Live positions are shared
  const la = await post("/api/rush/live", { matchId: m.id, d: 120.5, x: 2.3, y: 0, mode: "run", score: 900 }, a);
  assert.equal(la.status, 200);
  const lb = await post("/api/rush/live", { matchId: m.id, d: 80, x: 0, y: 1, mode: "jump", score: 500 }, b);
  const tzRow = lb.json.players.find((p) => p.nation === "tz");
  assert.equal(tzRow.d, 120.5); assert.equal(tzRow.liveScore, 900); assert.equal(tzRow.me, false);

  // Both play the shared course; the match started 95 s ago
  await q("update rush_matches set starts_at = now() - interval '95 seconds', ends_at = now() - interval '5 seconds' where id = $1", [m.id]);
  await q("update rush_runs set started_at = now() - interval '95 seconds' where match_id = $1", [m.id]);
  const runA = bot(m.seed), runB = bot(m.seed, { lazy: true });
  const myA = qa.json.match.players.find((p) => p.me), myB = qb.json.match.players.find((p) => p.me);
  const fa = await post("/api/rush/finish", { runId: myA.runId, inputs: runA.inputs }, a);
  assert.equal(fa.status, 200, JSON.stringify(fa.json)); assert.equal(fa.json.match.status, "live");
  assert.ok(fa.json.rewards.some((r) => r.policy === "battle_played"));
  const fb = await post("/api/rush/finish", { runId: myB.runId, inputs: runB.inputs }, b);
  assert.equal(fb.status, 200);
  assert.equal(fb.json.match.status, "finished");
  assert.equal(fb.json.match.scoreA, runA.summary.score); assert.equal(fb.json.match.scoreB, runB.summary.score);
  assert.equal(fb.json.match.winner, "tz");

  const view = await call(`/api/rush/match?id=${m.id}`, { cookie: a });
  assert.ok(view.json.myRewards.some((r) => r.policy === "battle_win" && r.fc === 25));
  const loser = await call(`/api/rush/match?id=${m.id}`, { cookie: b });
  assert.ok(!loser.json.myRewards.some((r) => r.policy === "battle_win"));

  // Nation table and nation page
  const nb = await call("/api/rush/board?kind=nations&period=day");
  const tz = nb.json.rows.find((r) => r.nation === "tz"), ke = nb.json.rows.find((r) => r.nation === "ke");
  assert.ok(tz.w >= 1 && tz.points >= 3); assert.ok(ke.l >= 1);
  const page = await call("/api/rush/nation?code=tz");
  assert.equal(page.status, 200); assert.ok(page.json.battles.some((x) => x.id === m.id && x.result === "W"));
  assert.ok(page.json.challenges.length >= 3);
});

test("queue: leaving works and a fan can't be matched with their own nation", async () => {
  const c = await signUp("zzr_tz2", "tz"), d = await signUp("zzr_tz3", "tz");
  await q("delete from rush_queue where match_id is null");
  await post("/api/rush/queue", { nation: "tz" }, c);
  const r = await post("/api/rush/queue", { nation: "tz" }, d);
  assert.equal(r.json.state, "waiting"); assert.equal(r.json.mySide.length, 2);
  await q("update rush_queue set joined_at = now() - interval '50 seconds' where user_id = $1", [await userId("zzr_tz2")]);
  const r2 = await post("/api/rush/queue", { nation: "tz" }, c);
  assert.equal(r2.json.state, "no_opponent");
  assert.equal((await post("/api/rush/leave", {}, c)).status, 200);
  assert.equal((await q("select count(*)::int n from rush_queue where user_id = $1", [await userId("zzr_tz2")])).rows[0].n, 0);
});

test("Ligi Kuu battles: a club fan is never matched with a nation", async () => {
  const s = await signUp("zzr_simba", "simba"), t = await signUp("zzr_taifa", "tz"), y = await signUp("zzr_yanga", "yanga");
  await q("delete from rush_queue where match_id is null");
  assert.equal((await post("/api/rush/queue", { nation: "simba" }, s)).json.state, "waiting");
  const nat = await post("/api/rush/queue", { nation: "tz" }, t);
  assert.equal(nat.json.state, "waiting", "the nation fan sees no club as an opponent"); assert.equal(nat.json.opponents, null);
  await q("update rush_queue set joined_at = now() - interval '25 seconds' where user_id = $1", [await userId("zzr_simba")]);
  const m = await post("/api/rush/queue", { nation: "yanga" }, y);
  assert.equal(m.json.state, "matched", JSON.stringify(m.json));
  assert.deepEqual([m.json.match.a, m.json.match.b].sort(), ["simba", "yanga"]);
  assert.equal((await post("/api/rush/queue", { nation: "tz" }, t)).json.state, "waiting");
  await post("/api/rush/leave", {}, t);
});
