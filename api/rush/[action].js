// Stadium Rush API, one function for every action (keeps the Vercel function count low):
//   GET  /api/rush/me                      → your nation, best score, today's Fan Credit allowance
//   POST /api/rush/nation   { nation }     → save your nation
//   POST /api/rush/start    { nation }     → begin a solo run: { runId, seed }
//   POST /api/rush/finish   { runId, inputs } → server replays the run and returns the official score + FC
//   POST /api/rush/queue    { nation }     → join or refresh the national battle queue (poll every ~1.5 s)
//   POST /api/rush/leave                   → leave the queue
//   GET  /api/rush/match?id=               → match state and results
//   POST /api/rush/live     { matchId, d, x, y, mode, score } → report your position, get everyone's
//   GET  /api/rush/board?kind=players|nations&period=day|week|all
//   GET  /api/rush/nation?code=tz          → nation page
// Spot Kick online (one-on-one penalty shootouts, decided on the server):
//   POST /api/rush/pk-queue  { nation }    → join or refresh the shootout queue (poll every ~1.5 s)
//   POST /api/rush/pk-leave                → leave the queue
//   GET  /api/rush/pk-match?id=            → shootout state (also moves a due kick along)
//   POST /api/rush/pk-choose { matchId, n, shot | side } → your aim (shooter) or dive (keeper) for kick n
//   POST /api/rush/pk-forfeit { matchId }  → leave a live shootout
//   GET  /api/rush/pk-board?kind=players|nations&period=day|week|all → Spot Kick points tables
const { route, send, readJson, requireUser, currentUser, httpError } = require("../_lib/core");
const R = require("../_lib/rush");
const PK = require("../_lib/shootout");

const actionOf = (req) => {
  if (req.query && req.query.action) return String(req.query.action);
  return new URL(req.url, "http://x").pathname.split("/").filter(Boolean).pop();
};
const param = (req, k) => new URL(req.url, "http://x").searchParams.get(k);

const GET = {
  async me(req) {
    const user = await currentUser(req);
    const { nations } = await R.sharedMods();
    if (!user) return { signedIn: false, nations: nations.NATION_CODES, policies: R.POLICIES.map(({ id, fc, perDay, label }) => ({ id, fc, perDay, label })) };
    const [fan, prof, today] = await Promise.all([
      require("../_lib/core").q("select handle, team, pending_fc, credit_fc from fans where user_id = $1", [user.id]).then((r) => r.rows[0] || null),
      R.profile(user.id), R.todayRewards(user.id),
    ]);
    const nation = prof ? prof.nation : fan && nations.NATION_CODES.includes(fan.team) ? fan.team : null;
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
    const kind = param(req, "kind") === "players" ? "players" : "nations";
    const period = ["day", "week", "all"].includes(param(req, "period")) ? param(req, "period") : "week";
    return { kind, period, rows: kind === "players" ? await R.playerBoard(period) : await R.nationBoard(period) };
  },
  async nation(req) { return R.nationPage(String(param(req, "code") || "")); },
  async "pk-board"(req) {
    const u = await currentUser(req);
    const period = ["day", "week", "all"].includes(param(req, "period")) ? param(req, "period") : "week";
    return PK.board(param(req, "kind") === "nations" ? "nations" : "players", period, u && u.id);
  },
  async "pk-match"(req) { const u = await requireUser(req); return PK.view(String(param(req, "id") || ""), u.id); },
};

const POST = {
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
