// POST /api/auth/verify { country, phone, code } → signs in (creates the user on first login)
const { route, send, readJson, q, createSession } = require("../_lib/core");
const { normPhone } = require("../_lib/phone");
const { checkOtp } = require("../_lib/otp");
module.exports = route({
  POST: async (req, res) => {
    const body = await readJson(req);
    const phone = normPhone(body.phone, body.country);
    await checkOtp(phone, body.code);
    const { rows } = await q(
      `insert into users (phone) values ($1) on conflict (phone) do update set phone = excluded.phone returning id`, [phone]);
    const setCookie = await createSession(rows[0].id);
    const fan = await q("select handle from fans where user_id = $1", [rows[0].id]);
    send(res, 200, { signedIn: true, needsProfile: !fan.rows[0] }, { "Set-Cookie": setCookie });
  },
});
