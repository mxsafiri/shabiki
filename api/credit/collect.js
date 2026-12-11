// POST /api/credit/collect → move Fan Credit earned from packs into the fan's level
const { route, send, q, requireUser, httpError } = require("../_lib/core");
module.exports = route({
  POST: async (req, res) => {
    const user = await requireUser(req);
    const { rows } = await q(
      `update fans f set credit_fc = f.credit_fc + f.pending_fc, pending_fc = 0, points = f.points + case when f.pending_fc > 0 then 25 else 0 end
       from (select pending_fc as gained from fans where user_id = $1) g
       where f.user_id = $1 returning g.gained, f.credit_fc, f.pending_fc, f.points`, [user.id]);
    if (!rows[0]) throw httpError(409, "Create your fan profile first");
    send(res, 200, { gained: rows[0].gained, creditFc: rows[0].credit_fc, pendingFc: rows[0].pending_fc, points: rows[0].points });
  },
});
