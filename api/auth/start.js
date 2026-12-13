// POST /api/auth/start { country: "KE", phone: "0712 345 678", channel?: "whatsapp" | "sms" }
// → sends a 6-digit code by WhatsApp (SMS if WhatsApp isn't available or fails, or if asked for)
const { route, send, readJson, clientIp } = require("../_lib/core");
const { normPhone, maskPhone } = require("../_lib/phone");
const { startOtp } = require("../_lib/otp");
module.exports = route({
  POST: async (req, res) => {
    const body = await readJson(req);
    const phone = normPhone(body.phone, body.country);
    const r = await startOtp(phone, { channel: body.channel || "whatsapp", ip: clientIp(req) });
    send(res, 200, { sent: true, to: maskPhone(phone), ...r });
  },
});
