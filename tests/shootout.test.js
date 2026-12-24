// Spot Kick online: matchmaking, secret choices, server-decided kicks, timeouts, forfeits.
// Run: npm test (test usernames start zzk_)
require("../scripts/env");
Object.assign(process.env, { SIGNUPS_MAX_PER_IP_HOUR: "1000" });
const test = require("node:test");
const assert = require("node:assert");
const http = require("node:http");
const { q, closeDb } = require("../api/_lib/core");
const { cleanupHandles } = require("./_db");
const PK = require("../api/_lib/shootout").PK;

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
  await cleanupHandles("zzk_");
  Object.assign(PK, { firstSec: 0, animSec: 0 });            // no waiting between kicks in tests
});
test.after(async () => { server.close(); await cleanupHandles("zzk_"); await closeDb(); });

const call = async (path, { method = "GET", body, cookie } = {}) => {
  const r = await fetch(base + path, { method, headers: { "Content-Type": "application/json", "X-Real-IP": "10.7.7.8", ...(cookie ? { Cookie: cookie } : {}) }, body: body && JSON.stringify(body) });
  return { status: r.status, json: await r.json().catch(() => ({})), cookie: (r.headers.get("set-cookie") || "").split(";")[0] };
};
const post = (path, body, cookie) => call(path, { method: "POST", body, cookie });
async function signUp(handle, team) {
  const r = await post("/api/auth/password", { mode: "signup", handle, password: "kariakoo-2027", team });
  assert.equal(r.status, 201, JSON.stringify(r.json)); return r.cookie;
}
async function pair(h1, n1, h2, n2) {
  const a = await signUp(h1, "yanga"), b = await signUp(h2, "simba");
  const w = await post("/api/rush/pk-queue", { nation: n1 }, a);
  assert.equal(w.json.state, "waiting");
  const m = await post("/api/rush/pk-queue", { nation: n2 }, b);
  assert.equal(m.json.state, "matched");
  const again = await post("/api/rush/pk-queue", { nation: n1 }, a);
  assert.equal(again.json.matchId, m.json.matchId, "both fans land in the same match");
  return { a, b, id: m.json.matchId };
}
const shoot = (id, n, shot, cookie) => post("/api/rush/pk-choose", { matchId: id, n, shot }, cookie);
const dive = (id, n, side, cookie) => post("/api/rush/pk-choose", { matchId: id, n, side }, cookie);

test("guests can't queue", async () => {
  assert.equal((await post("/api/rush/pk-queue", { nation: "tz" })).status, 401);
});

test("two fans are paired; choices stay secret until the kick is decided on the server", async () => {
  const { a, b, id } = await pair("zzk_ana", "tz", "zzk_ben", "ke");
  let v = (await call(`/api/rush/pk-match?id=${id}`, { cookie: a })).json;
  assert.equal(v.me, 0); assert.equal(v.shooter, 0); assert.equal(v.teams[1].nation, "ke");

  // The shooter can't dive and the keeper can't shoot
  assert.equal((await dive(id, 0, 1, a)).status, 400);
  assert.equal((await shoot(id, 0, { tx: 0, ty: 1, power: 0.5 }, b)).status, 400);
  v = (await shoot(id, 0, { tx: 2.4, ty: 0.8, power: 0.6 }, a)).json;
  assert.equal(v.n, 0, "waits for the keeper"); assert.equal(v.mine, "in");
  const bv = (await call(`/api/rush/pk-match?id=${id}`, { cookie: b })).json;
  assert.equal(bv.theirs, "in"); assert.equal(JSON.stringify(bv).includes("2.4"), false, "the keeper can't see the aim");

  v = (await dive(id, 0, -1, b)).json;                                // dives the wrong way
  assert.equal(v.n, 1); assert.equal(v.kicks[0].outcome, "goal"); assert.equal(v.kicks[0].side, -1);
  assert.equal(v.kicks[0].aim, undefined, "aims are never sent back");
  assert.ok(Math.abs(v.kicks[0].shot.tx - 2.4) < 0.4, "server scatter is small at this power");
  assert.equal(v.shooter, 1, "then b shoots");
  assert.equal((await shoot(id, 0, { tx: 1, ty: 1, power: 0.5 }, b)).status, 409, "an old kick can't be replayed");
});

test("the keeper reads it: a save", async () => {
  const { a, b, id } = await pair("zzk_cia", "ug", "zzk_dan", "ng");
  await dive(id, 0, 1, b);
  const v = (await shoot(id, 0, { tx: 1.9, ty: 0.6, power: 0.5 }, a)).json;
  assert.equal(v.kicks[0].outcome, "save");
});

test("running out of time: a missed kick, a keeper who stays put", async () => {
  const { a, id } = await pair("zzk_eve", "gh", "zzk_fay", "sn");
  const was = PK.chooseSec; PK.chooseSec = 0.4;
  try {
    await new Promise((r) => setTimeout(r, 600));
    let v = (await call(`/api/rush/pk-match?id=${id}`, { cookie: a })).json;
    assert.equal(v.kicks[0].outcome, "over"); assert.equal(v.kicks[0].timeout, "shot");
    PK.chooseSec = was;
    v = (await shoot(id, 1, { tx: 0.1, ty: 2.0, power: 0.5 }, (await signInAgain("zzk_fay")))).json;  // b shoots kick 1
    assert.equal(v.n, 1, "waits for the keeper");
    PK.chooseSec = 0.4; await new Promise((r) => setTimeout(r, 600));
    v = (await call(`/api/rush/pk-match?id=${id}`, { cookie: a })).json;
    assert.equal(v.kicks[1].timeout, "save"); assert.equal(v.kicks[1].side, 0);
  } finally { PK.chooseSec = was; }
});
async function signInAgain(handle) {
  const r = await post("/api/auth/password", { mode: "login", handle, password: "kariakoo-2027" });
  assert.equal(r.status, 200, JSON.stringify(r.json)); return r.cookie;
}

test("a full shootout ends early when it can't be caught, and the winner is recorded", async () => {
  const { a, b, id } = await pair("zzk_gus", "ma", "zzk_hal", "eg");
  let v;
  for (let k = 0; k < 10; k++) {
    v = (await call(`/api/rush/pk-match?id=${id}`, { cookie: a })).json;
    if (v.status === "done") break;
    const [sh, kp] = v.shooter === 0 ? [a, b] : [b, a];
    // a always scores (keeper dives away), b always misses wide
    if (v.shooter === 0) { await dive(id, v.n, -1, kp); v = (await shoot(id, v.n, { tx: 2.2, ty: 0.7, power: 0.55 }, sh)).json; }
    else { await dive(id, v.n, 0, kp); v = (await shoot(id, v.n, { tx: 6, ty: 1, power: 0.5 }, sh)).json; }
  }
  assert.equal(v.status, "done"); assert.equal(v.winner, 0); assert.equal(v.reason, "shootout");
  assert.equal(v.kicks.length, 6, "3–0 after three each is over");
  // Points: winner 30 + 5 a goal, loser 10; asking again doesn't award twice
  assert.equal((await call(`/api/rush/pk-match?id=${id}`, { cookie: a })).json.myPoints, 45);
  assert.equal((await call(`/api/rush/pk-match?id=${id}`, { cookie: b })).json.myPoints, 10);
  const { rows } = await q("select count(*)::int n, sum(points)::int p from pk_points where match_id = $1", [id]);
  assert.deepEqual(rows[0], { n: 2, p: 55 });
});

test("leaving hands the win to the other fan", async () => {
  const { a, b, id } = await pair("zzk_ivy", "cm", "zzk_jon", "za");
  const v = (await post("/api/rush/pk-forfeit", { matchId: id }, a)).json;
  assert.equal(v.status, "done"); assert.equal(v.winner, 1); assert.equal(v.reason, "forfeit");
  const bv = (await call(`/api/rush/pk-match?id=${id}`, { cookie: b })).json;
  assert.equal(bv.winner, 1); assert.equal(bv.me, 1);
  assert.equal(bv.myPoints, 30, "the fan left behind gets a win");
  assert.equal(v.myPoints, 0, "the fan who left gets nothing");
});

test("leaderboards: fans by points, nations by points per fan", async () => {
  const fans = (await call("/api/rush/pk-board?kind=players&period=day")).json.rows;
  const gus = fans.find((r) => r.handle === "zzk_gus"), jon = fans.find((r) => r.handle === "zzk_jon");
  assert.equal(gus.points, 45); assert.equal(gus.wins, 1); assert.equal(gus.nation, "ma");
  assert.equal(jon.points, 30);
  assert.ok(fans.findIndex((r) => r.handle === "zzk_gus") < fans.findIndex((r) => r.handle === "zzk_jon"));
  const nations = (await call("/api/rush/pk-board?kind=nations&period=week")).json.rows;
  const ma = nations.find((r) => r.nation === "ma");
  assert.ok(ma && ma.per_fan >= 45);
  assert.equal((await call("/api/rush/pk-board?kind=players&period=nonsense")).json.period, "week");
});

test("a match where neither fan plays stops with no result", async () => {
  const { a, b, id } = await pair("zzk_i1", "tz", "zzk_i2", "ke");
  await q("update pk_matches set turn_at = now() - interval '1 hour' where id = $1", [id]);
  let v;
  for (let i = 0; i < 6; i++) {
    v = (await call(`/api/rush/pk-match?id=${id}`, { cookie: a })).json;
    await q("update pk_matches set turn_at = now() - interval '1 hour' where id = $1", [id]);
  }
  v = (await call(`/api/rush/pk-match?id=${id}`, { cookie: b })).json;
  assert.equal(v.status, "done"); assert.equal(v.reason, "idle"); assert.equal(v.winner, null); assert.equal(v.kicks.length, 6);
  assert.equal((await q("select count(*)::int n from pk_points where match_id = $1", [id])).rows[0].n, 0, "no points for an abandoned match");
});

test("Ligi Kuu: clubs meet clubs, never nations", async () => {
  const club = await signUp("zzk_clubber", "simba"), nat = await signUp("zzk_natfan", "tz"), rival = await signUp("zzk_rival", "yanga");
  assert.equal((await post("/api/rush/pk-queue", { nation: "simba" }, club)).json.state, "waiting");
  assert.equal((await post("/api/rush/pk-queue", { nation: "tz" }, nat)).json.state, "waiting", "a nation fan is not paired with a club fan");
  const m = await post("/api/rush/pk-queue", { nation: "yanga" }, rival);
  assert.equal(m.json.state, "matched");
  const v = (await call(`/api/rush/pk-match?id=${m.json.matchId}`, { cookie: club })).json;
  assert.deepEqual(v.teams.map((t) => t.nation).sort(), ["simba", "yanga"]);
  await post("/api/rush/pk-leave", {}, nat);
  await post("/api/rush/pk-forfeit", { matchId: m.json.matchId }, club);
  const clubs = (await call("/api/rush/pk-board?kind=clubs&period=all")).json.rows;
  assert.ok(clubs.find((r) => r.nation === "yanga"), "the club table counts the win");
  assert.ok(!(await call("/api/rush/pk-board?kind=nations&period=all")).json.rows.find((r) => r.nation === "yanga"), "clubs stay out of the nation table");
  assert.equal((await post("/api/rush/pk-queue", { nation: "atlantis" }, nat)).status, 400);
});

test("a fan can switch club, and the rush club table lists all 16 clubs", async () => {
  const c = await signUp("zzk_switch", "tz");
  const me = require("../api/me");
  const res = await new Promise((resolve) => {
    const s = http.createServer((req, rs) => me(req, rs)).listen(0, async () => {
      const x = await fetch(`http://127.0.0.1:${s.address().port}/api/me`, { method: "POST", headers: { "Content-Type": "application/json", Cookie: c }, body: JSON.stringify({ change: "team", team: "kagera" }) });
      const bad = await fetch(`http://127.0.0.1:${s.address().port}/api/me`, { method: "POST", headers: { "Content-Type": "application/json", Cookie: c }, body: JSON.stringify({ change: "team", team: "atlantis" }) });
      s.close(); resolve({ x: x.status, bad: bad.status });
    });
  });
  assert.deepEqual(res, { x: 200, bad: 400 });
  assert.equal((await q("select team from fans where handle = 'zzk_switch'")).rows[0].team, "kagera");
  const board = (await call("/api/rush/board?kind=clubs&period=week")).json;
  assert.equal(board.rows.length, 16);
});
