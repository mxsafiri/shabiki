// GET /api/packs/open → ticket pool. POST /api/packs/open { pack: "free" | "starter" | "pro" | "legend" } → the cards pulled, new points and Fan Credit
const { route, send, readJson, requireUser } = require("../_lib/core");
const { openPack, ticketPool } = require("../_lib/cards");
module.exports = route({
  // GET → the sponsor ticket pool: how many are left, and whether it is live yet
  GET: async (req, res) => send(res, 200, { pool: await ticketPool() }),
  POST: async (req, res) => {
    const user = await requireUser(req);
    const { pack } = await readJson(req);
    send(res, 200, await openPack(user.id, String(pack || "")));
  },
});
