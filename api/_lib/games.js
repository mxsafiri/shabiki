// Stadium Rush on the server: profile country, practice runs (seed issued here, inputs replayed here),
// National Battle results from the match server, Fan Credit rewards, leaderboards and nation pages.
// The browser never sends a score: only its inputs. Scores come from replaying the game rules.
const crypto = require("node:crypto");
const { q, tx, httpError, audit } = require("./core");

const sim = () => import("../../games/stadium-rush/js/sim/sim.js");
const nationsMod = () => import("../../games/stadium-rush/js/sim/nations.js");
// A run is 90 s of play; anything faster can't be real. Tests can lower this outside production.
const minRunMs = () => (!require("./core").isProd() && process.env.GAME_MIN_RUN_MS ? Number(process.env.GAME_MIN_RUN_MS) : 88_000);
const MAX_RUN_MS = 30 * 60_000;
const STARTS_PER_HOUR = 40;
const dailyCap = () => Number(process.env.GAME_FC_DAILY_CAP || 30);
const tzDay = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);   // Tanzania day (UTC+3)

async function checkNation(code) {
  const { isNation } = await nationsMod();
  if (!isNation(code)) throw httpError(400, "Pick a country", { field: "nation" });
  return code;
}
async function fanOf(userId) {
  const { rows } = await q("select handle, team, game_nation from fans where user_id = $1", [userId]);
  if (!rows[0]) throw httpError(409, "Create your fan profile first");
  return rows[0];
}

// ---------- Profile ----------
async function profile(user) {
  if (!user) return { signedIn: false };
  const { rows } = await q(
    `select f.handle, f.team, f.game_nation, f.credit_fc, f.pending_fc,
       (select max(score) from game_runs r where r.user_id = f.user_id and r.status = 'scored') as best,
       (select max(score) from game_runs r where r.user_id = f.user_id and r.status = 'scored' and r.day = $2) as today,
       (select coalesce(sum(fc), 0) from game_rewards w where w.user_id = f.user_id and w.day = $2) as fc_today
     from fans f where f.user_id = $1`, [user.id, tzDay()]);
  const f = rows[0];
  if (!f) return { signedIn: true, handle: null };
  return { signedIn: true, handle: f.handle, nation: f.game_nation, best: f.best || 0, today: f.today || 0, fcToday: Number(f.fc_today), fcCap: dailyCap() };
}
async function setNation(user, nation) {
  await checkNation(nation);
  const { rowCount } = await q("update fans set game_nation = $2 where user_id = $1", [user.id, nation]);
  if (!rowCount) throw httpError(409, "Create your fan profile first");
  return { nation };
}

// ---------- Practice runs ----------
async function startRun(user, nation) {
  await checkNation(nation);
  await fanOf(user.id);
  const { rows: [c] } = await q("select count(*)::int n from game_runs where user_id = $1 and started_at > now() - interval '1 hour'", [user.id]);
  if (c.n >= STARTS_PER_HOUR) throw httpError(429, "That's a lot of runs. Take a breather and try again soon.");
  const seed = crypto.randomBytes(4).readUInt32LE(0);
  const { rows } = await q("insert into game_runs (user_id, kind, nation, seed) values ($1, 'practice', $2, $3) returning id", [user.id, nation, seed]);
  return { runId: rows[0].id, seed };
}
async function finishRun(user, runId, log) {
  if (typeof runId !== "string" || !/^[0-9a-f-]{36}$/.test(runId)) throw httpError(400, "Unknown run");
  const { rows: [run] } = await q("select * from game_runs where id = $1 and user_id = $2", [runId, user.id]);
  if (!run) throw httpError(404, "Unknown run");
  if (run.status !== "started") throw httpError(409, "This run was already submitted");
  const elapsed = Date.now() - new Date(run.started_at).getTime();
  const reject = async (reason) => {
    await q("update game_runs set status = 'rejected', reject_reason = $2, finished_at = now() where id = $1", [run.id, reason]);
    await audit(user.id, "game.run_rejected", { run: run.id, reason });
    throw httpError(422, "This run couldn't be verified, so it doesn't count");
  };
  if (elapsed < minRunMs()) return reject("too_fast");
  if (elapsed > MAX_RUN_MS) return reject("expired");
  const { replay } = await sim();
  let r;
  try { r = replay(Number(run.seed), log); } catch (e) { return reject("bad_inputs: " + e.message); }
  // Only update a run that is still open, so a double submit can't score twice
  const { rowCount } = await q(
    `update game_runs set status = 'scored', score = $2, distance = $3, tokens = $4, goals = $5, best_combo = $6, hits = $7, inputs = $8, finished_at = now()
     where id = $1 and status = 'started'`, [run.id, r.score, r.distance, r.tokens, r.goals, r.bestCombo, r.hits, log.length]);
  if (!rowCount) throw httpError(409, "This run was already submitted");
  const reward = await award(user.id, { kind: "run_score", score: r.score, runId: run.id, day: tzDay() });
  const best = await q("select max(score) as best from game_runs where user_id = $1 and status = 'scored'", [user.id]);
  const rank = await q(
    `select count(*)::int + 1 as rank from (select user_id, max(score) s from game_runs where status = 'scored' and day = $1 and nation = $2 group by user_id) b where b.s > $3`,
    [run.day, run.nation, r.score]);
  return { ...r, best: best.rows[0].best, rank: rank.rows[0].rank, reward };
}

// ---------- Fan Credit ----------
// Picks the best active policy this result qualifies for that the fan hasn't had today, within the daily cap.
// Runs in one transaction; the unique (user, policy, day) key stops duplicates even under races.
async function award(userId, { kind, score = 0, runId = null, matchId = null, day }) {
  const { rows: policies } = await q(
    `select * from game_reward_policies where active and kind = $1 and threshold <= $2
       and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())
     order by fc desc`, [kind, score]);
  if (!policies.length) return null;
  return tx(async (c) => {
    await c.query("select 1 from fans where user_id = $1 for update", [userId]);   // one award at a time per fan
    const { rows: [t] } = await c.query("select coalesce(sum(fc), 0)::int as fc from game_rewards where user_id = $1 and day = $2", [userId, day]);
    const room = dailyCap() - t.fc;
    if (room <= 0) return { fc: 0, note: "You've reached today's Fan Credit limit from Stadium Rush. Your score still counts." };
    for (const p of policies) {
      const fc = Math.min(p.fc, room);
      const ins = await c.query(
        `insert into game_rewards (user_id, policy, day, fc, run_id, match_id) values ($1, $2, $3, $4, $5, $6)
         on conflict (user_id, policy, day) do nothing returning id`, [userId, p.code, day, fc, runId, matchId]);
      if (!ins.rowCount) continue;
      await c.query("update fans set pending_fc = pending_fc + $2 where user_id = $1", [userId, fc]);
      await c.query("insert into audit_log (actor_id, action, detail) values ($1, 'game.fc_awarded', $2)", [userId, { policy: p.code, fc, run: runId, match: matchId, day }]);
      return { fc, policy: p.code, label: p.label };
    }
    return { fc: 0, note: "Fan Credit for this already earned today. Your score still counts." };
  });
}

// ---------- National Battles (called by the match server) ----------
async function saveBattle(results) {
  const [a, b] = results.nations;
  const day = tzDay();
  const teamSize = Math.max(...results.nations.map(n => results.players.filter(p => p.nation === n).length));
  const { replay } = await sim();
  const { rows: [m] } = await q(
    `insert into game_matches (room, nation_a, nation_b, team_a, team_b, team_size, winner, seed, day, ranked)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) on conflict (room) do nothing returning id`,
    [results.id, a, b, results.team[a], results.team[b], teamSize, results.winner, results.seed, day, results.players.every(p => !!p.uid)]);
  if (!m) return { saved: false, rewards: {} };      // already saved
  const rewards = {};
  for (const p of results.players) {
    let runId = null;
    if (p.uid) {
      // Double-check the match server's score by replaying the inputs it recorded
      const check = replay(results.seed, p.log);
      if (check.score !== p.score) { await audit(p.uid, "game.battle_mismatch", { match: m.id, server: p.score, replay: check.score }); continue; }
      const ins = await q(
        `insert into game_runs (user_id, kind, nation, seed, status, score, distance, tokens, goals, best_combo, hits, inputs, match_id, day, started_at, finished_at)
         values ($1, 'battle', $2, $3, 'scored', $4, $5, $6, $7, $8, $9, $10, $11, $12, now() - interval '95 seconds', now()) returning id`,
        [p.uid, p.nation, results.seed, p.score, p.distance, p.tokens, p.goals, p.bestCombo, p.hits, p.log.length, m.id, day]);
      runId = ins.rows[0].id;
    }
    await q("insert into game_match_players (match_id, user_id, name, nation, score, rank, finished) values ($1, $2, $3, $4, $5, $6, $7)",
      [m.id, p.uid || null, p.name, p.nation, p.score, p.rank, p.connected]);
    if (p.uid && p.connected) {
      const won = results.winner === p.nation;
      const r = (won && await award(p.uid, { kind: "battle_win", matchId: m.id, runId, day })) || null;
      rewards[p.id] = r && r.fc > 0 ? r : await award(p.uid, { kind: "battle_finish", matchId: m.id, runId, day }) || r;
    }
  }
  return { saved: true, matchId: m.id, rewards };
}

// ---------- Leaderboards ----------
const PERIODS = { day: "r.day = $1::date", week: "r.day > $1::date - 7", all: "$1::date is not null" };
async function leaderboard({ scope = "players", period = "day", nation = null, limit = 50 }, user) {
  if (!PERIODS[period]) throw httpError(400, "period is day, week or all");
  const today = tzDay();
  if (scope === "players") {
    if (nation) await checkNation(nation);
    const params = [today, Math.min(100, Number(limit) || 50)];
    let where = `r.status = 'scored' and ${PERIODS[period]}`;
    if (nation) { params.push(nation); where += ` and r.nation = $${params.length}`; }
    const { rows } = await q(
      `select f.handle, r.nation, max(r.score)::int as score, count(*)::int as runs, r.user_id
       from game_runs r join fans f on f.user_id = r.user_id where ${where}
       group by f.handle, r.nation, r.user_id order by score desc limit $2`, params);
    return { scope, period, nation, rows: rows.map((r, i) => ({ rank: i + 1, handle: r.handle, nation: r.nation, score: r.score, runs: r.runs, you: !!user && r.user_id === user.id })) };
  }
  if (scope === "nations") {
    // League: 3 points a battle win, 1 a draw, from ranked battles (everyone signed in). Battle points = sum of validated team scores (equal teams).
    // Supporter average = mean of each fan's best run, so a big fan base alone doesn't win it.
    const mp = "m.ranked and " + (period === "all" ? "$1::date is not null" : period === "day" ? "m.day = $1::date" : "m.day > $1::date - 7");
    const { rows } = await q(
      `with sides as (
         select nation_a as nation, team_a as pts, case when winner = nation_a then 3 when winner is null then 1 else 0 end as league, (winner = nation_a)::int as won from game_matches m where ${mp}
         union all
         select nation_b, team_b, case when winner = nation_b then 3 when winner is null then 1 else 0 end, (winner = nation_b)::int from game_matches m where ${mp}),
       battles as (select nation, sum(league)::int league, sum(pts)::bigint battle_points, count(*)::int played, sum(won)::int won from sides group by nation),
       bests as (select r.nation, r.user_id, max(r.score) s from game_runs r where r.status = 'scored' and ${PERIODS[period]} group by r.nation, r.user_id),
       fans as (select nation, count(*)::int supporters, round(avg(s))::int avg_best from bests group by nation)
       select n.code as nation, n.name, coalesce(b.league, 0) league, coalesce(b.battle_points, 0)::bigint battle_points, coalesce(b.played, 0) played, coalesce(b.won, 0) won,
              coalesce(f.supporters, 0) supporters, coalesce(f.avg_best, 0) avg_best
       from game_nations n left join battles b on b.nation = n.code left join fans f on f.nation = n.code
       where n.enabled order by league desc, battle_points desc, avg_best desc, n.sort`, [today]);
    return { scope, period, rows: rows.map((r, i) => ({ rank: i + 1, ...r, battle_points: Number(r.battle_points) })) };
  }
  throw httpError(400, "scope is players or nations");
}
async function nationPage(code, user) {
  await checkNation(code);
  const [table, top, recent, challenges] = await Promise.all([
    leaderboard({ scope: "nations", period: "all" }),
    leaderboard({ scope: "players", period: "week", nation: code, limit: 10 }, user),
    q(`select m.nation_a, m.nation_b, m.team_a, m.team_b, m.winner, m.team_size, m.ranked, m.ended_at from game_matches m
       where m.nation_a = $1 or m.nation_b = $1 order by m.ended_at desc limit 10`, [code]),
    q(`select label, kind, threshold, fc, campaign, ends_at from game_reward_policies where active and (ends_at is null or ends_at > now()) order by fc desc`),
  ]);
  const me = table.rows.find(r => r.nation === code);
  return { nation: code, standing: me, nations: table.rows.length, topSupporters: top.rows, recent: recent.rows, challenges: challenges.rows, fcCap: dailyCap() };
}

module.exports = { profile, setNation, startRun, finishRun, award, saveBattle, leaderboard, nationPage, tzDay };
