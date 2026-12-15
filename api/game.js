// Stadium Rush API (one function, to stay within Vercel's function limit). ?op= picks the action:
//   GET  ?op=profile                    → signed-in fan's game profile (country, best, FC today)
//   POST ?op=profile   { nation }       → save the fan's Stadium Rush country
//   POST ?op=run       { action: "start", nation }   → server-issued seed for a ranked practice run
//   POST ?op=run       { action: "finish", runId, log } → replays the inputs, saves the score, awards FC
//   GET  ?op=leaderboard&scope=players|nations&period=day|week|all[&nation=tz]
//   GET  ?op=nation&code=tz             → a country's page: standing, recent battles, top supporters, challenges
//   POST ?op=ticket    { guestKey? }    → a signed ticket for the National Battle match server (REALTIME_URL)
const crypto = require("node:crypto");
const { route, send, readJson, q, currentUser, requireUser, httpError, isProd, secret, hmac } = require("./_lib/core");
const { sign } = require("./_lib/gameTicket");
const games = require("./_lib/games");

const op = (req) => new URL(req.url, "http://x").searchParams;
async function ticket(req, res) {
  const url = process.env.REALTIME_URL || (process.env.VERCEL || isProd() ? "" : "ws://localhost:3101");   // on Vercel, only when configured
  if (!url) throw httpError(503, "National Battles aren't switched on yet", { code: "realtime_off" });
  let who = null;
  try {
    const user = await currentUser(req);
    if (user) {
      const { rows } = await q("select handle, team from fans where user_id = $1", [user.id]);
      if (rows[0]) who = { uid: user.id, name: rows[0].handle, team: rows[0].team, guest: false };
    }
  } catch (e) { if (isProd()) throw e; }   // local dev without a database: play as a guest
  if (!who) {
    // Guests keep a private random key in their browser; their public id is derived from it, so they can
    // rejoin a match after a dropped connection, and other players (who only see the id) can't pose as them.
    const body = await readJson(req);
    const key = typeof body.guestKey === "string" && /^[A-Za-z0-9_-]{20,64}$/.test(body.guestKey) ? body.guestKey : null;
    const h = key ? hmac("guest:" + key) : crypto.randomBytes(16).toString("hex");
    who = { uid: "g_" + h.slice(0, 16), name: "guest" + (parseInt(h.slice(16, 22), 16) % 9000 + 1000), guest: true };
  }
  send(res, 200, { ticket: sign(who, secret()), url, name: who.name, guest: who.guest });
}
module.exports = route({
  GET: async (req, res) => {
    const p = op(req);
    switch (p.get("op")) {
      case "profile": return send(res, 200, await games.profile(await currentUser(req)));
      case "leaderboard": return send(res, 200, await games.leaderboard({ scope: p.get("scope") || "players", period: p.get("period") || "day", nation: p.get("nation") || null, limit: p.get("limit") }, await currentUser(req)));
      case "nation": return send(res, 200, await games.nationPage(p.get("code"), await currentUser(req)));
      default: throw httpError(404, "Unknown action");
    }
  },
  POST: async (req, res) => {
    switch (op(req).get("op")) {
      case "ticket": return ticket(req, res);
      case "profile": { const user = await requireUser(req); const b = await readJson(req); return send(res, 200, await games.setNation(user, b.nation)); }
      case "run": {
        const user = await requireUser(req); const b = await readJson(req);
        if (b.action === "start") return send(res, 201, await games.startRun(user, b.nation));
        if (b.action === "finish") return send(res, 200, await games.finishRun(user, b.runId, b.log));
        throw httpError(400, "action is start or finish");
      }
      default: throw httpError(404, "Unknown action");
    }
  },
});
