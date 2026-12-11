// GET /api/handles?h=neema_fc → { available: true|false }
const { route, send, q, httpError } = require("./_lib/core");
module.exports = route({
  GET: async (req, res) => {
    const h = new URL(req.url, "http://x").searchParams.get("h")?.toLowerCase() || "";
    if (!/^[a-z0-9_.]{3,16}$/.test(h)) throw httpError(400, "Usernames are 3–16 letters, numbers, _ or .");
    const { rows } = await q("select 1 from fans where handle = $1", [h]);
    send(res, 200, { handle: h, available: !rows[0] });
  },
});
