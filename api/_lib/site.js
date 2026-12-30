// The main site's live pieces: the activity ticker and the mini-games' daily points.
const { q, tx, httpError } = require("./core");

// What each mini-game pays, once a day. The browser reports the result, so the amounts stay small
// and capped: at most 110 points a day across all three (a single card is worth 50).
const GAMES = {
  quiz: (s) => Math.max(0, Math.min(5, s | 0)) * 10 + (s >= 5 ? 10 : 0),   // 10 a correct answer, +10 for 5/5
  scramble: (s) => (s >= 1 ? 20 : 0),                                      // solved a word
  memory: (s) => (s >= 1 ? (s <= 12 ? 30 : 20) : 0),                       // finished; s = moves
};
const TODAY = "(now() at time zone 'Africa/Dar_es_Salaam')::date";

async function claimGame(userId, game, score) {
  const pay = GAMES[game];
  if (!pay) throw httpError(400, "Unknown game");
  const pts = pay(Number(score) || 0);
  return tx(async (c) => {
    const ins = await c.query(
      `insert into minigame_plays (user_id, game, day, score, points) values ($1, $2, ${TODAY}, $3, $4)
       on conflict do nothing returning points`, [userId, game, Number(score) | 0, pts]);
    if (!ins.rows.length || pts === 0) {
      const f = await c.query("select points from fans where user_id = $1", [userId]);
      return { gained: 0, already: !ins.rows.length, points: f.rows[0] ? f.rows[0].points : 0 };
    }
    const f = await c.query("update fans set points = points + $2 where user_id = $1 returning points", [userId, pts]);
    return { gained: pts, already: false, points: f.rows[0] ? f.rows[0].points : 0 };
  });
}

// Real things fans did in the last 7 days: big card pulls, top runs, live shootout wins.
async function activity() {
  const { rows } = await q(
    `(select 'card' as type, c.claimed_at as at, f.handle, d.name as what, c.rarity, c.claim_no as n, null::text as nation
        from cards c join fans f on f.user_id = c.first_claimer_id join artifact_designs d on d.id = c.design_id
       where c.claimed_at > now() - interval '7 days' and c.source in ('pack', 'free_pack')
         and (c.rarity in ('epic', 'legendary') or c.claim_no <= 10)
       order by c.claimed_at desc limit 12)
     union all
     (select 'run', r.finished_at, f.handle, null, null, r.score, r.nation
        from rush_runs r join fans f on f.user_id = r.user_id
       where r.status = 'finished' and r.finished_at > now() - interval '7 days' and r.score > 0
       order by r.finished_at desc limit 8)
     union all
     (select 'shootout', p.created_at, f.handle, o.goals::text, null, p.goals, p.nation
        from pk_points p join fans f on f.user_id = p.user_id join pk_points o on o.match_id = p.match_id and o.user_id <> p.user_id
       where p.won and p.created_at > now() - interval '7 days'
       order by p.created_at desc limit 8)
     order by at desc limit 16`);
  return rows.map((r) => r.type === "shootout" ? { type: r.type, at: r.at, handle: r.handle, nation: r.nation, us: r.n, them: Number(r.what) }
    : r.type === "run" ? { type: r.type, at: r.at, handle: r.handle, nation: r.nation, score: r.n }
    : { type: r.type, at: r.at, handle: r.handle, what: r.what, rarity: r.rarity, n: r.n });
}

// Live counter. A browser pings about once a minute while a page is open.
async function ping(vid, userId) {
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(vid || "")) return false;
  await q(`insert into visitors (id, user_id) values ($1, $2)
           on conflict (id) do update set last_seen = now(), user_id = coalesce($2, visitors.user_id)
           where visitors.last_seen < now() - interval '20 seconds'`, [vid, userId || null]);
  return true;
}
async function pulse() {
  const { rows: [r] } = await q(`select
      (select count(*) from visitors where last_seen > now() - interval '2 minutes')::int live,
      (select count(*) from visitors)::int visitors,
      (select count(*) from fans)::int fans,
      ((select count(*) from rush_runs where status = 'finished') + (select count(*) from pk_points)
        + (select count(*) from minigame_plays))::int plays`);
  return r;
}

module.exports = { GAMES, claimGame, activity, ping, pulse };
