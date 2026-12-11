// POST /api/packs/open { pack: "free" | "starter" | "pro" | "legend" } → the cards pulled, new points and Fan Credit
const { route, send, readJson, requireUser } = require("../_lib/core");
const { openPack } = require("../_lib/cards");
module.exports = route({
  POST: async (req, res) => {
    const user = await requireUser(req);
    const { pack } = await readJson(req);
    send(res, 200, await openPack(user.id, String(pack || "")));
  },
});
