// GET /api/health: is the API up and can it reach the database?
const { route, send, q } = require("./_lib/core");
module.exports = route({
  GET: async (req, res) => {
    const { rows } = await q("select now() as db_time");
    send(res, 200, { ok: true, dbTime: rows[0].db_time });
  },
});
