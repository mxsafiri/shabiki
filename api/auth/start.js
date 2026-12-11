// POST /api/auth/start { phone } → sends a 6-digit SMS code
const { route, send, readJson, normPhone, maskPhone } = require("../_lib/core");
const { startOtp } = require("../_lib/otp");
module.exports = route({
  POST: async (req, res) => {
    const phone = normPhone((await readJson(req)).phone);
    const extra = await startOtp(phone);
    send(res, 200, { sent: true, to: maskPhone(phone), ...extra });
  },
});
