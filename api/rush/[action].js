// Stadium Rush API, one function for every action (keeps the Vercel function count low):
//   GET  /api/rush/me                      → your nation, best score, today's Fan Credit allowance
//   POST /api/rush/nation   { nation }     → save your nation
//   POST /api/rush/start    { nation }     → begin a solo run: { runId, seed }
//   POST /api/rush/finish   { runId, inputs } → server replays the run and returns the official score + FC
//   POST /api/rush/queue    { nation }     → join or refresh the national battle queue (poll every ~1.5 s)
//   POST /api/rush/leave                   → leave the queue
//   GET  /api/rush/match?id=               → match state and results
//   POST /api/rush/live     { matchId, d, x, y, mode, score } → report your position, get everyone's
//   GET  /api/rush/board?kind=players|nations|clubs&period=day|week|all
//   GET  /api/rush/nation?code=tz          → nation page
//   POST /api/rush/partner-request { name, kind, phone } → a business asks for an invite
//   GET  /api/rush/fans                    → the site's top fans by points (packs, weekly credit), and your rank
//   GET  /api/rush/activity                → the ticker: real card pulls, runs and shootout wins, last 7 days
//   POST /api/rush/minigame { game, score } → save a site mini-game's points (once per game per day)
//   GET  /api/rush/pulse                   → live counter: browsers live now, ever, fans, games played
//   POST /api/rush/ping { vid }            → this browser is here (about once a minute)
//   POST /api/rush/waitlist { phone }      → join the app launch waitlist
// Spot Kick online (one-on-one penalty shootouts, decided on the server):
//   POST /api/rush/pk-queue  { nation }    → join or refresh the shootout queue (poll every ~1.5 s)
//   POST /api/rush/pk-leave                → leave the queue
//   GET  /api/rush/pk-match?id=            → shootout state (also moves a due kick along)
//   POST /api/rush/pk-choose { matchId, n, shot | side } → your aim (shooter) or dive (keeper) for kick n
//   POST /api/rush/pk-forfeit { matchId }  → leave a live shootout
//   GET  /api/rush/pk-board?kind=players|nations|clubs&period=day|week|all → Spot Kick points tables
const { route, send, readJson, requireUser, currentUser, httpError, q, clientIp } = require("../_lib/core");
const R = require("../_lib/rush");
const PK = require("../_lib/shootout");
const SITE = require("../_lib/site");

const actionOf = (req) => {
  if (req.query && req.query.action) return String(req.query.action);
  return new URL(req.url, "http://x").pathname.split("/").filter(Boolean).pop();
};
const param = (req, k) => new URL(req.url, "http://x").searchParams.get(k);

const GET = {
  async me(req) {
    const user = await currentUser(req);
    const { nations } = await R.sharedMods();
    if (!user) return { signedIn: false, nations: nations.SIDE_CODES, policies: R.POLICIES.map(({ id, fc, perDay, label }) => ({ id, fc, perDay, label })) };
    const [fan, prof, today] = await Promise.all([
      require("../_lib/core").q("select handle, team, pending_fc, credit_fc from fans where user_id = $1", [user.id]).then((r) => r.rows[0] || null),
      R.profile(user.id), R.todayRewards(user.id),
    ]);
    const nation = prof ? prof.nation : fan && nations.SIDE_CODES.includes(fan.team) ? fan.team : null;
    return { signedIn: true, fan, nation, best: prof ? prof.best_score : 0, runs: prof ? prof.runs : 0, today };
  },
  async match(req) {
    const user = await currentUser(req);
    const id = param(req, "id"); if (!id || !/^[0-9a-f-]{36}$/.test(id)) throw httpError(400, "Bad match id");
    const view = await R.matchView(id, user && user.id);
    const out = view.status === "live" && Date.now() > view.endsAt + R.MATCH.graceSec * 1000 ? await R.settleMatch(id) : view;
    if (user && out.status === "finished") out.myRewards = await R.myBattleRewards(user.id, id);
    if (user) out.players = (await R.matchView(id, user.id)).players;
    return out;
  },
  async board(req) {
    const kind = ["players", "clubs"].includes(param(req, "kind")) ? param(req, "kind") : "nations";
    const period = ["day", "week", "all"].includes(param(req, "period")) ? param(req, "period") : "week";
    return { kind, period, rows: kind === "players" ? await R.playerBoard(period) : await R.nationBoard(period, kind === "clubs" ? "club" : "nation") };
  },
  async fans(req) {
    const u = await currentUser(req);
    const { rows } = await q(`select handle, team, points, user_id = $1 as me from fans order by points desc, created_at limit 10`, [u ? u.id : null]);
    let me = null;
    if (u) {
      const r = await q(`select f.handle, f.team, f.points,
                           (select count(*) from fans o where o.points > f.points or (o.points = f.points and o.created_at < f.created_at))::int + 1 as rank
                         from fans f where f.user_id = $1`, [u.id]);
      me = r.rows[0] || null;
    }
    return { rows, me };
  },
  async activity() { return { items: await SITE.activity() }; },
  async pulse() { return SITE.pulse(); },
  async nation(req) { return R.nationPage(String(param(req, "code") || "")); },
  async "pk-board"(req) {
    const u = await currentUser(req);
    const period = ["day", "week", "all"].includes(param(req, "period")) ? param(req, "period") : "week";
    return PK.board(["nations", "clubs"].includes(param(req, "kind")) ? param(req, "kind") : "players", period, u && u.id);
  },
  async "pk-match"(req) { const u = await requireUser(req); return PK.view(String(param(req, "id") || ""), u.id); },
};

const POST = {
  async minigame(req) {
    const u = await requireUser(req), b = await readJson(req);
    return SITE.claimGame(u.id, String(b.game || ""), b.score);
  },
  async nation(req) { const u = await requireUser(req); const { nation } = await readJson(req); await R.fanOf(u.id); await R.checkNation(nation); await R.setNation(u.id, nation); return { nation }; },
  async start(req) { const u = await requireUser(req); const { nation } = await readJson(req); return R.startRun(u.id, nation); },
  async finish(req) {
    const u = await requireUser(req); const { runId, inputs } = await readJson(req);
    if (!/^[0-9a-f-]{36}$/.test(String(runId))) throw httpError(400, "Bad run id");
    const out = await R.finishRun(u.id, runId, inputs);
    out.today = await R.todayRewards(u.id);
    return out;
  },
  async queue(req) {
    const u = await requireUser(req); const { nation } = await readJson(req);
    const out = await R.queuePoll(u.id, nation);
    if (out.matchId) out.match = await R.matchView(out.matchId, u.id);
    return out;
  },
  async leave(req) { const u = await requireUser(req); await R.leaveQueue(u.id); return { ok: true }; },
  async ping(req) {
    const b = await readJson(req), u = await currentUser(req).catch(() => null);
    return { ok: await SITE.ping(String(b.vid || ""), u && u.id) };
  },
  async waitlist(req) {
    const b = await readJson(req), phone = String(b.phone || "").replace(/[^0-9+]/g, "").slice(0, 16);
    if (phone.replace(/\D/g, "").length < 9) throw httpError(400, "Add a phone number");
    const ip = clientIp(req);
    const { rows: [n] } = await q("select count(*)::int c from waitlist where ip = $1 and created_at > now() - interval '1 hour'", [ip]);
    if (n.c >= 5) throw httpError(429, "Thanks, you're on the list already");
    await q("insert into waitlist (phone, ip) values ($1, $2) on conflict do nothing", [phone, ip]);
    return { ok: true };
  },
  async "partner-request"(req) {
    const b = await readJson(req);
    const name = String(b.name || "").trim().slice(0, 80), kind = String(b.kind || "").trim().slice(0, 40);
    const phone = String(b.phone || "").replace(/[^0-9+]/g, "").slice(0, 16);
    if (name.length < 2 || !kind || phone.replace(/\D/g, "").length < 9) throw httpError(400, "Add the business name, type and a phone number");
    const ip = clientIp(req);
    try {
      const { rows: [n] } = await q("select count(*)::int c from partner_requests where ip = $1 and created_at > now() - interval '1 hour'", [ip]);
      if (n.c >= 5) throw httpError(429, "Thanks, we have your request already");
      await q("insert into partner_requests (name, type, phone, ip) values ($1, $2, $3, $4)", [name, kind, phone, ip]);
    } catch (e) {
      if (e.code !== "42703") throw e;                        // ip column not migrated yet: save without it
      await q("insert into partner_requests (name, type, phone) values ($1, $2, $3)", [name, kind, phone]);
    }
    return { ok: true };
  },
  async "pk-queue"(req) { const u = await requireUser(req); const { nation } = await readJson(req); return PK.queuePoll(u.id, nation); },
  async "pk-leave"(req) { const u = await requireUser(req); await PK.leaveQueue(u.id); return { ok: true }; },
  async "pk-choose"(req) { const u = await requireUser(req); const b = await readJson(req); return PK.choose(u.id, b.matchId, b); },
  async "pk-forfeit"(req) { const u = await requireUser(req); const b = await readJson(req); return PK.forfeit(u.id, b.matchId); },
  async live(req) {
    const u = await requireUser(req); const b = await readJson(req);
    if (!/^[0-9a-f-]{36}$/.test(String(b.matchId))) throw httpError(400, "Bad match id");
    return R.live(u.id, b.matchId, b);
  },
};

module.exports = route({
  GET: async (req, res) => { const fn = GET[actionOf(req)]; if (!fn) throw httpError(404, "Not found"); send(res, 200, await fn(req)); },
  POST: async (req, res) => { const fn = POST[actionOf(req)]; if (!fn) throw httpError(404, "Not found"); send(res, 200, await fn(req)); },
});
