// GET /api/health: is the API up, can it reach the database, and can it send sign-in codes?
// Shows only setting NAMES that are missing, never their values.
const { route, send, q } = require("./_lib/core");
const { channelStatus } = require("./_lib/otp");
module.exports = route({
  GET: async (req, res) => {
    const { rows } = await q("select now() as db_time");
    const codes = { whatsapp: channelStatus("whatsapp"), sms: channelStatus("sms") };
    send(res, 200, { ok: true, dbTime: rows[0].db_time, signInCodes: codes.whatsapp.ready || codes.sms.ready, codes });
  },
});
