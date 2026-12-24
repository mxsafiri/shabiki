// Stadium Rush server logic: runs, score validation (server replay), Fan Credit policies,
// national battle matchmaking, live positions, results and leaderboards.
const crypto = require("node:crypto");
const { q, tx, httpError } = require("./core");

// The browser game and the server share one simulation and one nation list (ES modules).
let shared;
async function sharedMods() {
  if (!shared) {
    const [sim, nations] = await Promise.all([
      import("../../games/stadium-rush/src/shared/sim.mjs"),
      import("../../games/stadium-rush/src/shared/nations.mjs"),
    ]);
    shared = { sim, nations };
  }
  return shared;
}

const TZ = "Africa/Dar_es_Salaam";
const DAY = `(now() at time zone '${TZ}')::date`;
const MATCH = { size: 4, waitForFullSec: 20, startDelaySec: 8, durationSec: 90, staleSec: 8, noOpponentSec: 45, graceSec: 25 };
const MAX_INPUTS = 2000;                // far above what a human can do in 90 s

// ---------- Fan Credit policies (server-side only; edit here to change rewards) ----------
// when(run, ctx) decides eligibility for a validated run. perDay caps awards per fan per day (EAT).
const POLICIES = [
  { id: "daily_target", fc: 50, perDay: 1, label: "Daily target: score 4,000+", when: (r) => r.score >= 4000 },
  { id: "personal_best", fc: 10, perDay: 1, label: "New personal best", when: (r, c) => c.newBest && c.prevBest > 0 },
  { id: "battle_played", fc: 5, perDay: 5, label: "Played a national battle", when: (r) => !!r.match_id && r.score >= 1500 },
  { id: "battle_win", fc: 25, perDay: 3, label: "Your nation won the battle", when: () => false },   // awarded when a match is settled
];
const policy = (id) => POLICIES.find((p) => p.id === id);

// ---------- Helpers ----------
async function fanOf(userId) {
  const { rows } = await q("select handle, team from fans where user_id = $1", [userId]);
  if (!rows[0]) throw httpError(409, "Create your Mashabiki fan profile first", { needProfile: true });
  return rows[0];
}
async function checkNation(code) {
  const { nations } = await sharedMods();
  if (!nations.SIDE_CODES.includes(code)) throw httpError(400, "Pick your club or nation");
  return code;
}
const newSeed = () => crypto.randomBytes(6).toString("hex");

async function profile(userId) {
  const { rows } = await q("select nation, best_score, runs from rush_profiles where user_id = $1", [userId]);
  return rows[0] || null;
}
async function setNation(userId, nation) {
  await q(`insert into rush_profiles (user_id, nation) values ($1, $2)
           on conflict (user_id) do update set nation = excluded.nation, updated_at = now()`, [userId, nation]);
}
async function todayRewards(userId) {
  const { rows } = await q(`select policy, count(*)::int n, sum(fc)::int fc from rush_rewards where user_id = $1 and day = ${DAY} group by policy`, [userId]);
  const by = Object.fromEntries(rows.map((r) => [r.policy, r]));
  return POLICIES.map((p) => ({ id: p.id, label: p.label, fc: p.fc, perDay: p.perDay, used: by[p.id] ? by[p.id].n : 0 }));
}

// Award one policy inside a transaction; returns the award or null (limit reached / duplicate)
async function award(c, userId, pol, { runId = null, matchId = null }) {
  const { rows: cnt } = await c.query(`select count(*)::int n from rush_rewards where user_id = $1 and policy = $2 and day = ${DAY}`, [userId, pol.id]);
  if (cnt[0].n >= pol.perDay) return null;
  const ins = await c.query(
    `insert into rush_rewards (user_id, run_id, match_id, policy, day, n, fc) values ($1, $2, $3, $4, ${DAY}, $5, $6)
     on conflict do nothing returning fc`, [userId, runId, matchId, pol.id, cnt[0].n + 1, pol.fc]);
  if (!ins.rows[0]) return null;
  await c.query("update fans set pending_fc = pending_fc + $2 where user_id = $1", [userId, pol.fc]);
  return { policy: pol.id, label: pol.label, fc: pol.fc };
}

// ---------- Solo runs ----------
async function startRun(userId, nation) {
  await fanOf(userId); await checkNation(nation);
  await setNation(userId, nation);
  // Only one open solo run at a time: older unfinished ones are abandoned
  await q("update rush_runs set status = 'rejected', reject_reason = 'abandoned' where user_id = $1 and status = 'started' and match_id is null", [userId]);
  const seed = newSeed();
  const { rows } = await q("insert into rush_runs (user_id, nation, seed) values ($1, $2, $3) returning id, seed", [userId, nation, seed]);
  return { runId: rows[0].id, seed: rows[0].seed };
}

function parseInputs(inputs) {
  if (!Array.isArray(inputs) || inputs.length > MAX_INPUTS) throw httpError(400, "Bad input log");
  return inputs;
}

async function finishRun(userId, runId, inputs) {
  parseInputs(inputs);
  const { sim } = await sharedMods();
  const { rows } = await q(
    `select r.*, extract(epoch from (now() - r.started_at)) as elapsed from rush_runs r where r.id = $1 and r.user_id = $2`, [runId, userId]);
  const run = rows[0];
  if (!run) throw httpError(404, "Run not found");
  if (run.status !== "started") throw httpError(409, "This run was already submitted");
  const reject = async (reason) => {
    await q("update rush_runs set status = 'rejected', reject_reason = $2, finished_at = now() where id = $1", [runId, reason]);
    throw httpError(422, "This run could not be verified", { reason });
  };
  // A 90-second run cannot be submitted sooner than 90 seconds after it began (small allowance for clocks)
  if (run.elapsed < MATCH.durationSec - 3) await reject("too_fast");
  if (run.elapsed > 20 * 60) await reject("expired");
  let summary;
  try { summary = sim.replay(run.seed, inputs); } catch { await reject("bad_inputs"); }

  return tx(async (c) => {
    const upd = await c.query(
      `update rush_runs set status = 'finished', finished_at = now(), score = $2, distance = $3, tokens = $4, goals = $5, hits = $6, best_combo = $7, inputs = $8
       where id = $1 and status = 'started' returning id`,
      [runId, summary.score, summary.distance, summary.tokens, summary.goals, summary.hits, summary.bestCombo, inputs.length]);
    if (!upd.rows[0]) throw httpError(409, "This run was already submitted");
    const { rows: was } = await c.query("select best_score from rush_profiles where user_id = $1 for update", [userId]);
    await c.query(
      `insert into rush_profiles (user_id, nation, best_score, runs) values ($1, $2, $3, 1)
       on conflict (user_id) do update set best_score = greatest(rush_profiles.best_score, excluded.best_score), runs = rush_profiles.runs + 1, updated_at = now()`,
      [userId, run.nation, summary.score]);
    const prevBest = was[0] ? was[0].best_score : 0;
    const ctx = { prevBest, newBest: summary.score > prevBest };
    const rewards = [];
    for (const pol of POLICIES) if (pol.when({ ...summary, match_id: run.match_id }, ctx)) { const a = await award(c, userId, pol, { runId }); if (a) rewards.push(a); }
    if (run.match_id) await c.query("update rush_match_players set score = $3, run_id = $4 where match_id = $1 and user_id = $2", [run.match_id, userId, summary.score, runId]);
    return { runId, matchId: run.match_id, summary, best: Math.max(prevBest, summary.score), prevBest, newBest: ctx.newBest, rewards };
  }).then(async (out) => {
    if (out.matchId) out.match = await settleMatch(out.matchId);
    return out;
  });
}

// ---------- Matchmaking ----------
// Every poll refreshes the fan's place in the queue and tries to form a match, under one advisory lock.
async function queuePoll(userId, nation) {
  const fan = await fanOf(userId); await checkNation(nation);
  await setNation(userId, nation);
  return tx(async (c) => {
    await c.query("select pg_advisory_xact_lock(724411)");
    await c.query(`delete from rush_queue where match_id is null and seen_at < now() - make_interval(secs => $1)`, [MATCH.staleSec]);
    const mine = await c.query(
      `insert into rush_queue (user_id, nation, handle) values ($1, $2, $3)
       on conflict (user_id) do update set seen_at = now(),
         nation = case when rush_queue.match_id is null then excluded.nation else rush_queue.nation end,
         joined_at = case when rush_queue.nation <> excluded.nation and rush_queue.match_id is null then now() else rush_queue.joined_at end
       returning match_id, extract(epoch from (now() - joined_at))::int as waited`, [userId, nation, fan.handle]);
    let matchId = mine.rows[0].match_id;
    if (matchId) {
      const m = await c.query("select status, ends_at < now() as over from rush_matches where id = $1", [matchId]);
      if (!m.rows[0] || m.rows[0].over) { await c.query("delete from rush_queue where user_id = $1", [userId]); matchId = null; }
    }
    if (!matchId) matchId = await tryForm(c, nation);
    if (matchId) return { state: "matched", matchId };

    const kin = (await sharedMods()).nations.sameKind(nation);   // clubs meet clubs, nations meet nations
    const { rows: waiting } = await c.query(
      `select nation, count(*)::int n, max(extract(epoch from (now() - joined_at)))::int longest from rush_queue
       where match_id is null and nation = any($1) group by nation order by n desc`, [kin]);
    const { rows: lobby } = await c.query(
      `select handle, nation from rush_queue where match_id is null and nation = $1 order by joined_at limit 4`, [nation]);
    const others = waiting.filter((w) => w.nation !== nation);
    const waited = mine.rows[0].waited;
    return {
      state: others.length ? "forming" : waited >= MATCH.noOpponentSec ? "no_opponent" : "waiting",
      waited, mySide: lobby, opponents: others.length ? { nation: others[0].nation, n: others[0].n } : null,
      queue: waiting, fullAt: MATCH.size, formsAfter: MATCH.waitForFullSec,
    };
  });
}

async function tryForm(c, myNation) {
  const { rows: groups } = await c.query(
    `select nation, count(*)::int n, min(joined_at) first from rush_queue where match_id is null and nation = any($1) group by nation`,
    [(await sharedMods()).nations.sameKind(myNation)]);
  const mine = groups.find((g) => g.nation === myNation);
  if (!mine) return null;
  const opp = groups.filter((g) => g.nation !== myNation).sort((a, b) => b.n - a.n || a.first - b.first)[0];
  if (!opp) return null;
  const { rows: age } = await c.query(
    `select extract(epoch from (now() - min(joined_at)))::int s from rush_queue where match_id is null and nation in ($1, $2)`, [myNation, opp.nation]);
  let size = 0;
  if (mine.n >= MATCH.size && opp.n >= MATCH.size) size = MATCH.size;
  else if (age[0].s >= MATCH.waitForFullSec) size = Math.min(mine.n, opp.n, MATCH.size);
  if (!size) return null;

  // Nation A is whoever has waited longest, so sides are stable for both groups
  const [A, B] = mine.first <= opp.first ? [myNation, opp.nation] : [opp.nation, myNation];
  const seed = newSeed();
  const { rows: m } = await c.query(
    `insert into rush_matches (nation_a, nation_b, size, seed, starts_at, ends_at)
     values ($1, $2, $3, $4, now() + make_interval(secs => $5), now() + make_interval(secs => $6)) returning id`,
    [A, B, size, seed, MATCH.startDelaySec, MATCH.startDelaySec + MATCH.durationSec]);
  const matchId = m[0].id;
  for (const n of [A, B]) {
    const { rows: ps } = await c.query(
      `select user_id, handle from rush_queue where match_id is null and nation = $1 order by joined_at limit $2 for update`, [n, size]);
    for (const p of ps) {
      const run = await c.query(
        `insert into rush_runs (user_id, nation, seed, match_id, started_at) select $1, $2, $3, $4, starts_at from rush_matches where id = $4 returning id`,
        [p.user_id, n, seed, matchId]);
      await c.query("insert into rush_match_players (match_id, user_id, nation, handle, run_id) values ($1, $2, $3, $4, $5)", [matchId, p.user_id, n, p.handle, run.rows[0].id]);
      await c.query("update rush_queue set match_id = $2 where user_id = $1", [p.user_id, matchId]);
    }
  }
  return matchId;
}

async function leaveQueue(userId) { await q("delete from rush_queue where user_id = $1 and match_id is null", [userId]); }

// ---------- Matches ----------
async function matchView(matchId, userId) {
  const { rows } = await q(
    `select id, nation_a, nation_b, size, seed, status, score_a, score_b, winner,
            (extract(epoch from starts_at) * 1000)::bigint starts_at, (extract(epoch from ends_at) * 1000)::bigint ends_at,
            (extract(epoch from now()) * 1000)::bigint server_now
     from rush_matches where id = $1`, [matchId]);
  if (!rows[0]) throw httpError(404, "Match not found");
  const m = rows[0];
  const { rows: players } = await q(
    `select mp.user_id = $2 as me, mp.handle, mp.nation, mp.score, mp.live_d, mp.live_x, mp.live_y, mp.live_mode, mp.live_score,
            extract(epoch from (now() - mp.seen_at))::int as idle, mp.run_id, r.status as run_status
     from rush_match_players mp left join rush_runs r on r.id = mp.run_id where mp.match_id = $1 order by mp.nation, mp.handle`, [matchId, userId || null]);
  return {
    id: m.id, a: m.nation_a, b: m.nation_b, size: m.size, seed: m.seed, status: m.status,
    startsAt: Number(m.starts_at), endsAt: Number(m.ends_at), serverNow: Number(m.server_now),
    scoreA: m.score_a, scoreB: m.score_b, winner: m.winner,
    players: players.map((p, i) => ({
      id: i, me: !!p.me, runId: p.me ? p.run_id : undefined, handle: p.handle, nation: p.nation, score: p.score,
      d: p.live_d, x: p.live_x, y: p.live_y, mode: p.live_mode, liveScore: p.live_score,
      status: p.run_status === "finished" ? "finished" : p.run_status === "rejected" ? "invalid" : p.idle > 6 ? "away" : "running",
    })),
  };
}

const LIVE_MODES = new Set(["run", "jump", "slide", "stumble"]);
async function live(userId, matchId, b) {
  const num = (v, lo, hi) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, +v)) : 0);
  await q(
    `update rush_match_players set live_d = $3, live_x = $4, live_y = $5, live_mode = $6, live_score = $7, seen_at = now()
     where match_id = $1 and user_id = $2`,
    [matchId, userId, num(b.d, 0, 5000), num(b.x, -4, 4), num(b.y, 0, 4), LIVE_MODES.has(b.mode) ? b.mode : "run", Math.round(num(b.score, 0, 1e6))]);
  return matchView(matchId, userId);
}

// Team score = sum of the official (replayed) scores of its players. Settled when everyone has
// submitted, or once the grace period after the final whistle has passed (missing runs count 0).
async function settleMatch(matchId) {
  const done = await tx(async (c) => {
    const { rows } = await c.query(
      `select m.*, now() > m.ends_at + make_interval(secs => $2) as late,
              (select count(*) from rush_match_players mp join rush_runs r on r.id = mp.run_id where mp.match_id = m.id and r.status = 'started')::int open
       from rush_matches m where id = $1 for update`, [matchId, MATCH.graceSec]);
    const m = rows[0];
    if (!m || m.status !== "live" || (m.open > 0 && !m.late)) return null;
    await c.query(`update rush_runs set status = 'rejected', reject_reason = 'not_submitted', finished_at = now() where match_id = $1 and status = 'started'`, [matchId]);
    const { rows: t } = await c.query(
      `select coalesce(sum(score) filter (where nation = $2), 0)::int a, coalesce(sum(score) filter (where nation = $3), 0)::int b from rush_match_players where match_id = $1`,
      [matchId, m.nation_a, m.nation_b]);
    const winner = t[0].a > t[0].b ? m.nation_a : t[0].b > t[0].a ? m.nation_b : "draw";
    await c.query("update rush_matches set status = 'finished', score_a = $2, score_b = $3, winner = $4 where id = $1", [matchId, t[0].a, t[0].b, winner]);
    if (winner !== "draw") {
      const { rows: winners } = await c.query(`select user_id, run_id from rush_match_players where match_id = $1 and nation = $2 and score > 0`, [matchId, winner]);
      for (const w of winners) await award(c, w.user_id, policy("battle_win"), { runId: null, matchId });
    }
    return true;
  });
  void done;
  return matchView(matchId);
}

async function myBattleRewards(userId, matchId) {
  const { rows } = await q("select policy, fc from rush_rewards where user_id = $1 and match_id = $2", [userId, matchId]);
  return rows.map((r) => ({ policy: r.policy, label: policy(r.policy).label, fc: r.fc }));
}

// ---------- Leaderboards ----------
const PERIOD = {
  day: `(finished_at at time zone '${TZ}')::date = ${DAY}`,
  week: `date_trunc('week', finished_at at time zone '${TZ}') = date_trunc('week', now() at time zone '${TZ}')`,
  all: "true",
};
const MPERIOD = {
  day: `(ends_at at time zone '${TZ}')::date = ${DAY}`,
  week: `date_trunc('week', ends_at at time zone '${TZ}') = date_trunc('week', now() at time zone '${TZ}')`,
  all: "true",
};

async function playerBoard(period, nation = null, limit = 50) {
  const where = PERIOD[period] || PERIOD.week;
  const { rows } = await q(
    `select f.handle, r.nation, max(r.score)::int best, count(*)::int runs
     from rush_runs r join fans f on f.user_id = r.user_id
     where r.status = 'finished' and ${where} ${nation ? "and r.nation = $2" : ""}
     group by f.handle, r.nation order by best desc limit $1`, nation ? [limit, nation] : [limit]);
  return rows;
}

// Nation table: league points from battles (win 3, draw 1), then average validated score per run,
// so a nation with more fans cannot top the table on numbers alone.
async function nationBoard(period, kind = "nation") {
  const { nations } = await sharedMods();
  const list = kind === "club" ? nations.CLUBS : nations.NATIONS;
  const rw = PERIOD[period] || PERIOD.week, mw = MPERIOD[period] || MPERIOD.week;
  const [runs, bat] = await Promise.all([
    q(`select nation, count(*)::int runs, count(distinct user_id)::int fans, round(avg(score))::int avg, max(score)::int best
       from rush_runs where status = 'finished' and ${rw} group by nation`),
    q(`select n.nation,
              count(*) filter (where m.winner = n.nation)::int w, count(*) filter (where m.winner = 'draw')::int d,
              count(*) filter (where m.winner <> n.nation and m.winner <> 'draw')::int l
       from rush_matches m cross join lateral (values (m.nation_a), (m.nation_b)) n(nation)
       where m.status = 'finished' and ${mw} group by n.nation`),
  ]);
  const R = Object.fromEntries(runs.rows.map((r) => [r.nation, r])), B = Object.fromEntries(bat.rows.map((r) => [r.nation, r]));
  return list.map((n) => {
    const r = R[n.code] || { runs: 0, fans: 0, avg: 0, best: 0 }, b = B[n.code] || { w: 0, d: 0, l: 0 };
    return { nation: n.code, points: b.w * 3 + b.d, w: b.w, d: b.d, l: b.l, runs: r.runs, fans: r.fans, avg: r.avg || 0, best: r.best || 0 };
  }).sort((x, y) => y.points - x.points || y.avg - x.avg || y.runs - x.runs);
}

async function nationPage(code) {
  await checkNation(code);
  const kind = (await sharedMods()).nations.kindOf(code);   // a club's page ranks it among clubs
  const [week, all, fans, battles] = await Promise.all([
    nationBoard("week", kind), nationBoard("all", kind), playerBoard("week", code, 10),
    q(`select id, nation_a, nation_b, score_a, score_b, winner, ends_at from rush_matches
       where status = 'finished' and (nation_a = $1 or nation_b = $1) order by ends_at desc limit 8`, [code]),
  ]);
  const rankOf = (list) => list.findIndex((x) => x.nation === code) + 1;
  return {
    nation: code, rankWeek: rankOf(week), rankAll: rankOf(all), week: week.find((x) => x.nation === code), all: all.find((x) => x.nation === code),
    topFans: fans,
    battles: battles.rows.map((b) => ({ id: b.id, vs: b.nation_a === code ? b.nation_b : b.nation_a, us: b.nation_a === code ? b.score_a : b.score_b, them: b.nation_a === code ? b.score_b : b.score_a, result: b.winner === "draw" ? "D" : b.winner === code ? "W" : "L", at: b.ends_at })),
    challenges: POLICIES.map((p) => ({ label: p.label, fc: p.fc, perDay: p.perDay })),
  };
}

module.exports = {
  POLICIES, MATCH, sharedMods, fanOf, checkNation, profile, setNation, todayRewards,
  startRun, finishRun, queuePoll, leaveQueue, matchView, live, settleMatch, myBattleRewards,
  playerBoard, nationBoard, nationPage,
};
