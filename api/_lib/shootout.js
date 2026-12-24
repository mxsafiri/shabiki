// Spot Kick online: matchmaking and server-decided penalty shootouts between two fans.
// Each kick, the shooter's aim and the keeper's dive are submitted in secret; when both are in (or time
// runs out) the server adds the shot scatter, decides goal or save with the shared rules and records it.
// Both phones then play the same kick. No background jobs: any request moves a due kick along.
const crypto = require("node:crypto");
const { q, tx, httpError } = require("./core");
const { fanOf, checkNation, sharedMods } = require("./rush");

const PK = {
  chooseSec: Number(process.env.PK_CHOOSE_SEC) || 12,   // time to aim or pick a side (env only to slow it for tests)
  animSec: 5,           // time both phones get to play a kick before the next one opens
  firstSec: 4,          // walk-out before the first kick
  staleSec: 8,          // queue rows older than this are gone
  abandonSec: 30,       // a player silent this long forfeits
  noOpponentSec: 40,    // after this, offer the computer instead
  points: { win: 30, loss: 10, goal: 5 },   // live shootouts only; a fan who leaves gets nothing
  idleKicks: 6,         // this many kicks in a row with neither fan choosing ends the match with no result
};

let rules;
const loadRules = async () => (rules ||= await import("../../games/penalty/src/shared/rules.mjs"));
const rand = () => crypto.randomInt(0, 1 << 30) / (1 << 30);
const UUID = /^[0-9a-f-]{36}$/;

async function queuePoll(userId, nation) {
  const fan = await fanOf(userId); await checkNation(nation);
  return queueTx(userId, nation, fan).catch((e) => {
    if (e && e.code === "42P01") throw httpError(503, "Live shootouts are switching on. Try again soon.");   // tables not migrated yet
    throw e;
  });
}
async function queueTx(userId, nation, fan) {
  return tx(async (c) => {
    await c.query("select pg_advisory_xact_lock(724412)");      // one matchmaker at a time
    await c.query(`delete from pk_queue where match_id is null and seen_at < now() - make_interval(secs => $1)`, [PK.staleSec]);
    const mine = await c.query(
      `insert into pk_queue (user_id, nation, handle) values ($1, $2, $3)
       on conflict (user_id) do update set seen_at = now(), nation = case when pk_queue.match_id is null then excluded.nation else pk_queue.nation end
       returning match_id, extract(epoch from (now() - joined_at))::int as waited`, [userId, nation, fan.handle]);
    let matchId = mine.rows[0].match_id;
    if (matchId) {
      const m = await c.query("select status from pk_matches where id = $1", [matchId]);
      if (!m.rows[0] || m.rows[0].status !== "live") { await c.query("delete from pk_queue where user_id = $1", [userId]); matchId = null; }
      else return { state: "matched", matchId };
    }
    // Pair with whoever has waited longest, preferring a fan of another side. Clubs meet clubs, nations meet nations.
    const kin = (await sharedMods()).nations.sameKind(nation);
    const { rows: [other] } = await c.query(
      `select user_id, nation, handle from pk_queue where match_id is null and user_id <> $1 and nation = any($3)
       order by (nation <> $2) desc, joined_at limit 1`, [userId, nation, kin]);
    if (!other) {
      const waited = mine.rows[0].waited;
      return { state: waited >= PK.noOpponentSec ? "no_opponent" : "waiting", waited };
    }
    const { rows: [m] } = await c.query(
      `insert into pk_matches (user_a, user_b, nation_a, nation_b, handle_a, handle_b, turn_at)
       values ($1, $2, $3, $4, $5, $6, now() + make_interval(secs => $7)) returning id`,
      [other.user_id, userId, other.nation, nation, other.handle, fan.handle, PK.firstSec]);
    await c.query("update pk_queue set match_id = $1 where user_id in ($2, $3)", [m.id, userId, other.user_id]);
    return { state: "matched", matchId: m.id };
  });
}

async function leaveQueue(userId) { await q("delete from pk_queue where user_id = $1 and match_id is null", [userId]); }

function teamOf(m, userId) { return m.user_a === userId ? 0 : m.user_b === userId ? 1 : -1; }

// Rebuild the shootout from the stored kicks
function shootoutOf(R, kicks) { const so = R.createShootout(); for (const k of kicks) so.record(k.team, k.outcome === "goal"); return so; }

// Move the match along: record the current kick if it's ready, or end it on a forfeit. Locked, so it runs once.
async function advance(c, matchId, userId) {
  const R = await loadRules();
  const { rows: [m] } = await c.query(
    `select *, extract(epoch from (now() - turn_at)) as since_open,
            extract(epoch from (now() - a_seen)) as a_quiet, extract(epoch from (now() - b_seen)) as b_quiet
     from pk_matches where id = $1 for update`, [matchId]);
  if (!m) throw httpError(404, "Match not found");
  const me = teamOf(m, userId);
  if (me >= 0) await c.query(`update pk_matches set ${me === 0 ? "a_seen" : "b_seen"} = now() where id = $1`, [matchId]);
  if (m.status !== "live") return;

  // Forfeit: the other player has gone quiet (only someone still in the match can claim it)
  if (me >= 0) {
    const quiet = me === 0 ? m.b_quiet : m.a_quiet;
    if (quiet > PK.abandonSec) {
      await c.query(`update pk_matches set status = 'done', winner = $2, reason = 'forfeit', finished_at = now() where id = $1`, [matchId, me]);
      return;
    }
  }
  const so = shootoutOf(R, m.kicks);
  if (so.over()) {
    await c.query(`update pk_matches set status = 'done', winner = $2, reason = 'shootout', finished_at = now() where id = $1`, [matchId, so.winner()]);
    return;
  }
  const both = m.pend_shot != null && m.pend_side != null;
  if (!both && m.since_open < PK.chooseSec) return;

  // Decide the kick
  const team = so.next();
  const aim = m.pend_shot;
  const side = m.pend_side == null ? 0 : m.pend_side;
  let shot, outcome;
  if (!aim) { shot = { tx: 0, ty: 3.4, power: 0.5, curve: 0 }; outcome = "over"; }          // shooter ran out of time
  else { shot = R.applyScatter(aim, rand); outcome = R.resolveShot(shot, { side, reach: so.suddenDeath() ? 1.05 : 1 }); }
  const kick = { team, aim, shot, side, outcome, timeout: !aim ? "shot" : m.pend_side == null ? "save" : null, idle: !aim && m.pend_side == null };
  const kicks = [...m.kicks, kick];
  const after = shootoutOf(R, kicks);
  // Both fans still connected but nobody is playing: stop rather than run sudden death forever
  if (kicks.length >= PK.idleKicks && kicks.slice(-PK.idleKicks).every((k) => k.idle)) {
    await c.query(`update pk_matches set kicks = $2, pend_shot = null, pend_side = null, status = 'done', winner = null, reason = 'idle', finished_at = now() where id = $1`,
      [matchId, JSON.stringify(kicks)]);
    return;
  }
  await c.query(
    `update pk_matches set kicks = $2, pend_shot = null, pend_side = null, turn_at = now() + make_interval(secs => $3),
       status = $4, winner = $5, reason = $6, finished_at = case when $4 = 'done' then now() else null end where id = $1`,
    [matchId, JSON.stringify(kicks), PK.animSec, after.over() ? "done" : "live", after.over() ? after.winner() : null, after.over() ? "shootout" : null]);
}

// Points for a finished match, written once (the primary key makes repeats a no-op)
async function award(m, R) {
  if (m.status !== "done" || m.winner == null || !["shootout", "forfeit"].includes(m.reason)) return;
  const so = shootoutOf(R, m.kicks), P = PK.points;
  const rows = [0, 1].map((t) => {
    const won = m.winner === t, goals = so.goals(t);
    const pts = m.reason === "forfeit" && !won ? 0 : (won ? P.win : P.loss) + P.goal * goals;
    return [m.id, t ? m.user_b : m.user_a, t ? m.nation_b : m.nation_a, pts, won, goals];
  });
  for (const r of rows) {
    await q(`insert into pk_points (match_id, user_id, nation, points, won, goals) values ($1, $2, $3, $4, $5, $6)
             on conflict do nothing`, r);
  }
}

async function view(matchId, userId) {
  if (!UUID.test(String(matchId))) throw httpError(400, "Bad match id");
  await tx((c) => advance(c, matchId, userId));
  const { rows: [m] } = await q(
    `select *, extract(epoch from (turn_at - now())) as to_open from pk_matches where id = $1`, [matchId]);
  const R = await loadRules();
  const me = teamOf(m, userId);
  const so = shootoutOf(R, m.kicks);
  const next = m.status === "live" ? so.next() : null;
  let myPoints = null;
  if (m.status === "done") {
    await award(m, R);
    if (me >= 0) myPoints = (await q("select points from pk_points where match_id = $1 and user_id = $2", [m.id, userId])).rows[0]?.points ?? 0;
  }
  const toOpen = Math.max(0, Number(m.to_open));
  return {
    id: m.id, status: m.status, winner: m.winner, reason: m.reason, me,
    teams: [{ nation: m.nation_a, handle: m.handle_a }, { nation: m.nation_b, handle: m.handle_b }],
    kicks: m.kicks.map(({ team, shot, side, outcome, timeout }) => ({ team, shot, side, outcome, timeout })),   // aims stay private
    n: m.kicks.length, shooter: next,
    opensInMs: Math.round(toOpen * 1000),
    closesInMs: Math.max(0, Math.round((Number(m.to_open) + PK.chooseSec) * 1000)),
    mine: me < 0 || next == null ? null : next === me ? (m.pend_shot ? "in" : null) : m.pend_side != null ? "in" : null,
    theirs: me < 0 || next == null ? null : next === me ? (m.pend_side != null ? "in" : null) : m.pend_shot ? "in" : null,
    chooseSec: PK.chooseSec, myPoints,
  };
}

async function choose(userId, matchId, body) {
  if (!UUID.test(String(matchId))) throw httpError(400, "Bad match id");
  return tx(async (c) => {
    await advance(c, matchId, userId);
    const { rows: [m] } = await c.query("select *, extract(epoch from (now() - turn_at)) as since_open from pk_matches where id = $1 for update", [matchId]);
    const me = teamOf(m, userId);
    if (me < 0) throw httpError(403, "You're not in this match");
    if (m.status !== "live") throw httpError(409, "The shootout is over");
    if (Number(body.n) !== m.kicks.length) throw httpError(409, "That kick has already been taken");
    if (m.since_open < -1) throw httpError(409, "Not yet: the next kick hasn't opened");
    const R = await loadRules();
    const shooter = shootoutOf(R, m.kicks).next();
    if (shooter === me) {
      const s = body.shot || {};
      const num = (v, lo, hi) => { const x = Number(v); if (!Number.isFinite(x)) throw httpError(400, "Bad shot"); return Math.max(lo, Math.min(hi, x)); };
      const aim = { tx: num(s.tx, -8, 8), ty: num(s.ty, 0, 6), power: num(s.power, 0.3, 1), curve: num(s.curve ?? 0, -0.6, 0.6) };
      await c.query("update pk_matches set pend_shot = coalesce(pend_shot, $2) where id = $1", [matchId, JSON.stringify(aim)]);
    } else {
      const side = Number(body.side);
      if (![-1, 0, 1].includes(side)) throw httpError(400, "Bad side");
      await c.query("update pk_matches set pend_side = coalesce(pend_side, $2) where id = $1", [matchId, side]);
    }
    await advance(c, matchId, userId);
  }).then(() => view(matchId, userId));
}

// Leaving a live shootout hands the win to the other fan
async function forfeit(userId, matchId) {
  if (!UUID.test(String(matchId))) throw httpError(400, "Bad match id");
  await q(`update pk_matches set status = 'done', winner = case when user_a = $2 then 1 else 0 end, reason = 'forfeit', finished_at = now()
           where id = $1 and status = 'live' and $2 in (user_a, user_b)`, [matchId, userId]);
  await q("delete from pk_queue where user_id = $1", [userId]);
  return view(matchId, userId);
}

// Leaderboards: fans by points, and nations by points per fan (so a nation can't top it on numbers alone)
const TZ = "Africa/Dar_es_Salaam";
const WHEN = {
  day: `(created_at at time zone '${TZ}')::date = (now() at time zone '${TZ}')::date`,
  week: `date_trunc('week', created_at at time zone '${TZ}') = date_trunc('week', now() at time zone '${TZ}')`,
  all: "true",
};
async function board(kind, period, userId) {
  const where = WHEN[period] || WHEN.week;
  if (kind === "nations" || kind === "clubs") {
    const { nations } = await sharedMods();
    const { rows } = await q(
      `select nation, sum(points)::int points, count(distinct user_id)::int fans, count(*)::int played,
              count(*) filter (where won)::int wins, round(sum(points)::numeric / count(distinct user_id))::int per_fan
       from pk_points where ${where} and nation = any($1) group by nation order by per_fan desc, points desc`,
      [kind === "clubs" ? nations.CLUB_CODES : nations.NATION_CODES]);
    return { kind, period, rows };
  }
  const { rows } = await q(
    `select f.handle, p.user_id = $1 as me, (array_agg(p.nation order by p.created_at desc))[1] nation,
            sum(p.points)::int points, count(*)::int played, count(*) filter (where p.won)::int wins
     from pk_points p join fans f on f.user_id = p.user_id
     where ${where.replace(/created_at/g, "p.created_at")} group by f.handle, p.user_id order by points desc, wins desc limit 50`,
    [userId || null]);
  return { kind: "players", period, rows };
}

module.exports = { PK, queuePoll, leaveQueue, view, choose, forfeit, board };
