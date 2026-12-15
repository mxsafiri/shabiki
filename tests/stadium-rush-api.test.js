// Stadium Rush API: profile country, ranked practice runs (server seed + input replay), Fan Credit rules,
// National Battle saving, leaderboards, nation page and match tickets. Test usernames start zzr_.
require("../scripts/env");
Object.assign(process.env, { SIGNUPS_MAX_PER_IP_HOUR: "1000" });
const test = require("node:test");
const assert = require("node:assert");
const http = require("node:http");
const { q, closeDb } = require("../api/_lib/core");
const { cleanupHandles } = require("./_db");
const games = require("../api/_lib/games");
const { verify } = require("../api/_lib/gameTicket");

const routes = { "/api/auth/password": "../api/auth/password", "/api/game": "../api/game" };
const PREFIX = "zzr_";
let server, base, sim;
test.before(async () => {
  sim = await import("../games/stadium-rush/js/sim/sim.js");
  server = http.createServer((req, res) => { const r = routes[new URL(req.url, "http://x").pathname]; if (!r) { res.statusCode = 404; return res.end(); } require(r)(req, res); });
  await new Promise(r => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  await cleanupMatches(); await cleanupHandles(PREFIX);
});
test.after(async () => { server.close(); await cleanupMatches(); await cleanupHandles(PREFIX); await closeDb(); });
async function cleanupMatches() {
  await q("delete from game_matches where room like 'zzr-%'");
}
const call = async (path, { method = "GET", body, cookie } = {}) => {
  const r = await fetch(base + path, { method, headers: { "Content-Type": "application/json", "X-Real-IP": "10.9.8.1", ...(cookie ? { Cookie: cookie } : {}) }, body: body && JSON.stringify(body) });
  return { status: r.status, json: await r.json().catch(() => ({})), cookie: (r.headers.get("set-cookie") || "").split(";")[0] };
};
const signup = async (handle) => (await call("/api/auth/password", { method: "POST", body: { mode: "signup", handle, password: "kariakoo-2027", team: "tz" } })).cookie;
const userId = async (handle) => (await q("select user_id from fans where handle = $1", [handle])).rows[0].user_id;
// Plays a run the way a decent player would, returning the input log
function play(seed) {
  const c = sim.makeCourse(seed), s = sim.createRun(c), log = [];
  while (!s.done) {
    let a = "";
    const i = c.obstacles.findIndex((o, k) => !s.dyn[k].done && o.z > s.z), o = c.obstacles[i];
    if (o) {
      const d = o.z - s.z, ln = Math.round(s.x / sim.LANE_W);
      if (o.type === "bar" && d < 6 && s.slide <= 0 && o.lane === ln) a = "S";
      else if ((o.type === "cone" || o.type === "tackle") && d < 4.5 && s.y === 0 && (o.type === "tackle" || o.lane === ln)) a = "J";
      else if ((o.type === "def" || o.type === "keeper") && d < 3 && s.skillCd === 0) a = "K";
      else if (o.type === "def" && d < 12 && Math.round(sim.obstacleLane(o, s.dyn[i], s.tick)) === ln) a = ln < 1 ? "R" : "L";
    }
    if (a) log.push([s.tick, a]);
    sim.step(s, a);
  }
  return { log, score: s.score };
}

let alice;
test("profile: guests see signed-out; fans save their country", async () => {
  assert.deepEqual((await call("/api/game?op=profile")).json, { signedIn: false });
  alice = await signup("zzr_alice");
  let p = (await call("/api/game?op=profile", { cookie: alice })).json;
  assert.equal(p.signedIn, true); assert.equal(p.handle, "zzr_alice"); assert.equal(p.nation, null); assert.equal(p.best, 0);
  assert.equal((await call("/api/game?op=profile", { method: "POST", body: { nation: "atlantis" }, cookie: alice })).status, 400);
  assert.equal((await call("/api/game?op=profile", { method: "POST", body: { nation: "tz" }, cookie: alice })).status, 200);
  p = (await call("/api/game?op=profile", { cookie: alice })).json;
  assert.equal(p.nation, "tz");
  assert.equal((await call("/api/game?op=profile", { method: "POST", body: { nation: "tz" } })).status, 401);
});

test("ranked run: a run finished too quickly is rejected and earns nothing", async () => {
  delete process.env.GAME_MIN_RUN_MS;
  const s = await call("/api/game?op=run", { method: "POST", body: { action: "start", nation: "tz" }, cookie: alice });
  assert.equal(s.status, 201); assert.ok(Number.isInteger(s.json.seed));
  const { log } = play(s.json.seed);
  const f = await call("/api/game?op=run", { method: "POST", body: { action: "finish", runId: s.json.runId, log }, cookie: alice });
  assert.equal(f.status, 422);
  const row = (await q("select status, reject_reason, score from game_runs where id = $1", [s.json.runId])).rows[0];
  assert.equal(row.status, "rejected"); assert.equal(row.reject_reason, "too_fast"); assert.equal(row.score, null);
});

test("ranked run: the server replays the inputs, saves the score and awards FC once", async () => {
  process.env.GAME_MIN_RUN_MS = "0";
  const before = (await q("select pending_fc from fans where handle = 'zzr_alice'")).rows[0].pending_fc;
  const s = await call("/api/game?op=run", { method: "POST", body: { action: "start", nation: "tz" }, cookie: alice });
  const { log, score } = play(s.json.seed);
  const f = await call("/api/game?op=run", { method: "POST", body: { action: "finish", runId: s.json.runId, log }, cookie: alice });
  assert.equal(f.status, 200);
  assert.equal(f.json.score, score, "server score = replayed score");
  assert.equal(f.json.best, score); assert.equal(f.json.rank, 1);
  const expected = score >= 10000 ? 10 : score >= 5000 ? 5 : 0;
  assert.equal(f.json.reward ? f.json.reward.fc : 0, expected);
  const after = (await q("select pending_fc from fans where handle = 'zzr_alice'")).rows[0].pending_fc;
  assert.equal(after - before, expected, "FC goes to pending Fan Credit");
  // submitting the same run again does nothing
  const again = await call("/api/game?op=run", { method: "POST", body: { action: "finish", runId: s.json.runId, log }, cookie: alice });
  assert.equal(again.status, 409);
  assert.equal((await q("select pending_fc from fans where handle = 'zzr_alice'")).rows[0].pending_fc, after);
  // someone else can't submit alice's run
  const bob = await signup("zzr_bob");
  assert.equal((await call("/api/game?op=run", { method: "POST", body: { action: "finish", runId: s.json.runId, log }, cookie: bob })).status, 404);
});

test("ranked run: a tampered input log is rejected", async () => {
  const s = await call("/api/game?op=run", { method: "POST", body: { action: "start", nation: "tz" }, cookie: alice });
  const f = await call("/api/game?op=run", { method: "POST", body: { action: "finish", runId: s.json.runId, log: [[50, "J"], [10, "J"]] }, cookie: alice });
  assert.equal(f.status, 422);
});

test("Fan Credit: once per policy per day, and never past the daily cap", async () => {
  const uid = await userId("zzr_alice");
  const day = games.tzDay();
  await q("delete from game_rewards where user_id = $1", [uid]);
  const a = await games.award(uid, { kind: "run_score", score: 20000, day });
  assert.equal(a.policy, "run_10000"); assert.equal(a.fc, 10);
  const b = await games.award(uid, { kind: "run_score", score: 20000, day });
  assert.equal(b.policy, "run_5000"); assert.equal(b.fc, 5);
  const c = await games.award(uid, { kind: "run_score", score: 20000, day });
  assert.equal(c.fc, 0, "both run policies used today");
  process.env.GAME_FC_DAILY_CAP = "18";
  const d = await games.award(uid, { kind: "battle_win", day });
  assert.equal(d.fc, 3, "capped at what's left of the daily limit");
  const e = await games.award(uid, { kind: "battle_finish", day });
  assert.equal(e.fc, 0); assert.match(e.note, /limit/);
  delete process.env.GAME_FC_DAILY_CAP;
  // concurrent awards can't double-pay
  await q("delete from game_rewards where user_id = $1", [uid]);
  const many = await Promise.all(Array.from({ length: 6 }, () => games.award(uid, { kind: "battle_win", day })));
  assert.equal(many.filter(r => r && r.fc > 0).length, 1);
  assert.equal((await q("select count(*)::int n from audit_log where actor_id = $1 and action = 'game.fc_awarded'", [uid])).rows[0].n >= 1, true);
});

test("National Battle results are saved once, checked by replay, and pay the winners", async () => {
  const uid = await userId("zzr_bob");
  await q("delete from game_rewards where user_id = $1", [uid]);
  const seed = 777;
  const pa = play(seed), sa = sim.replay(seed, pa.log);
  const guestScore = sim.replay(seed, []).score;
  const results = {
    id: "zzr-room-1", seed, nations: ["ke", "tz"], winner: sa.score > guestScore ? "tz" : "ke",
    team: { tz: sa.score, ke: guestScore },
    players: [
      { id: uid, uid, name: "zzr_bob", nation: "tz", guest: false, connected: true, log: pa.log, rank: 1, ...sa },
      { id: "g_1", uid: null, name: "guest1234", nation: "ke", guest: true, connected: true, log: [], rank: 2, ...sim.replay(seed, []) },
    ],
  };
  const r = await games.saveBattle(results);
  assert.equal(r.saved, true);
  assert.equal(r.rewards[uid].fc, 10, "winner gets the battle win reward");
  assert.equal(r.rewards.g_1, undefined, "guests earn nothing");
  const m = (await q("select * from game_matches where room = 'zzr-room-1'")).rows[0];
  assert.equal(m.team_a, guestScore); assert.equal(m.team_b, sa.score); assert.equal(m.winner, "tz"); assert.equal(m.team_size, 1);
  assert.equal((await q("select count(*)::int n from game_match_players where match_id = $1", [m.id])).rows[0].n, 2);
  assert.equal((await q("select score from game_runs where match_id = $1", [m.id])).rows[0].score, sa.score);
  assert.equal(m.ranked, false, "a battle with a guest doesn't count for the league");
  assert.equal((await games.saveBattle(results)).saved, false, "saving twice does nothing");
  // A battle where everyone is signed in is ranked
  const aliceId = await userId("zzr_alice");
  const ranked = { ...results, id: "zzr-room-3", players: [results.players[0], { ...results.players[1], id: aliceId, uid: aliceId, name: "zzr_alice", guest: false }] };
  await games.saveBattle(ranked);
  assert.equal((await q("select ranked from game_matches where room = 'zzr-room-3'")).rows[0].ranked, true);
  // A score that doesn't match the replay is not saved as a run
  const bad = { ...results, id: "zzr-room-2", players: [{ ...results.players[0], score: sa.score + 5000 }, results.players[1]] };
  await games.saveBattle(bad);
  const m2 = (await q("select id from game_matches where room = 'zzr-room-2'")).rows[0];
  assert.equal((await q("select count(*)::int n from game_runs where match_id = $1", [m2.id])).rows[0].n, 0);
});

test("leaderboards and the nation page", async () => {
  const day = (await call("/api/game?op=leaderboard&scope=players&period=day&nation=tz", { cookie: alice })).json;
  assert.ok(day.rows.some(r => r.handle === "zzr_alice" && r.you));
  assert.ok(day.rows.every((r, i, a) => i === 0 || a[i - 1].score >= r.score));
  const nations = (await call("/api/game?op=leaderboard&scope=nations&period=all")).json;
  assert.equal(nations.rows.length, 10);
  const tz = nations.rows.find(r => r.nation === "tz");
  assert.ok(tz.league >= 3 && tz.won >= 1 && tz.battle_points > 0);
  assert.equal((await call("/api/game?op=leaderboard&scope=nope")).status, 400);
  const page = (await call("/api/game?op=nation&code=tz")).json;
  assert.equal(page.nation, "tz"); assert.ok(page.standing.rank >= 1); assert.ok(page.recent.length >= 1); assert.ok(page.challenges.length >= 4);
  assert.equal((await call("/api/game?op=nation&code=xx")).status, 400);
});

test("match tickets: fans play under their username; guests keep the same id with their key", async () => {
  const secret = require("../api/_lib/core").secret();
  const t = await call("/api/game?op=ticket", { method: "POST", body: {}, cookie: alice });
  assert.equal(t.status, 200); assert.equal(t.json.name, "zzr_alice"); assert.equal(t.json.guest, false);
  const p = verify(t.json.ticket, secret);
  assert.equal(p.uid, await userId("zzr_alice"));
  const key = "abcdefghijklmnopqrstuvwxyz012345";
  const g1 = verify((await call("/api/game?op=ticket", { method: "POST", body: { guestKey: key } })).json.ticket, secret);
  const g2 = verify((await call("/api/game?op=ticket", { method: "POST", body: { guestKey: key } })).json.ticket, secret);
  assert.equal(g1.uid, g2.uid); assert.equal(g1.guest, true); assert.ok(!g1.uid.includes(key));
  assert.equal(verify(t.json.ticket + "x", secret), null);
  assert.equal(verify(t.json.ticket, "another-secret-another-secret-another"), null);
});
