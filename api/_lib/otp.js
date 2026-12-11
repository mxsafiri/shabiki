// One-time SMS codes for login (fans, partners and staff all sign in by phone).
const crypto = require("node:crypto");
const { q, hmac, httpError, isProd } = require("./core");

const TTL_MIN = 5, MAX_ATTEMPTS = 5, MAX_PER_10_MIN = 3;

async function sendSms(phone, text) {
  const provider = process.env.SMS_PROVIDER || "dev";
  if (provider === "dev") {
    if (isProd()) throw httpError(500, "SMS is not configured");
    console.log(`[sms:dev] to ${phone}: ${text}`);
    return;
  }
  if (provider === "africastalking") {
    const body = new URLSearchParams({ username: process.env.AT_USERNAME || "", to: phone, message: text });
    if (process.env.AT_SENDER_ID) body.set("from", process.env.AT_SENDER_ID);
    const host = process.env.AT_USERNAME === "sandbox" ? "api.sandbox.africastalking.com" : "api.africastalking.com";
    const r = await fetch(`https://${host}/version1/messaging`, {
      method: "POST",
      headers: { apiKey: process.env.AT_API_KEY || "", Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    if (!r.ok) { console.error("SMS failed", r.status, await r.text().catch(() => "")); throw httpError(502, "Couldn't send the SMS. Try again."); }
    return;
  }
  throw httpError(500, "Unknown SMS_PROVIDER");
}

async function startOtp(phone, purpose = "login") {
  const { rows } = await q("select count(*)::int as n from otp_codes where phone = $1 and created_at > now() - interval '10 minutes'", [phone]);
  if (rows[0].n >= MAX_PER_10_MIN) throw httpError(429, "Too many codes. Wait 10 minutes and try again.");
  const code = String(crypto.randomInt(0, 1e6)).padStart(6, "0");
  await q("insert into otp_codes (phone, code_hash, purpose, expires_at) values ($1, $2, $3, now() + make_interval(mins => $4))",
    [phone, hmac(`${phone}:${code}`), purpose, TTL_MIN]);
  await sendSms(phone, `Your Mashabiki code is ${code}. It expires in ${TTL_MIN} minutes. Don't share it.`);
  // Local testing only: hand the code back so no SMS is needed
  return !isProd() && process.env.OTP_DEV_ECHO === "1" ? { devCode: code } : {};
}

async function checkOtp(phone, code, purpose = "login") {
  if (!/^\d{6}$/.test(String(code || ""))) throw httpError(400, "Enter the 6-digit code");
  const { rows } = await q(
    `select id, code_hash, attempts from otp_codes where phone = $1 and purpose = $2 and used_at is null and expires_at > now()
     order by created_at desc limit 1`, [phone, purpose]);
  const row = rows[0];
  if (!row) throw httpError(400, "Code expired. Ask for a new one.");
  if (row.attempts >= MAX_ATTEMPTS) throw httpError(429, "Too many wrong tries. Ask for a new code.");
  const ok = crypto.timingSafeEqual(Buffer.from(row.code_hash), Buffer.from(hmac(`${phone}:${code}`)));
  if (!ok) { await q("update otp_codes set attempts = attempts + 1 where id = $1", [row.id]); throw httpError(400, "That code isn't right"); }
  await q("update otp_codes set used_at = now() where id = $1", [row.id]);
}

module.exports = { startOtp, checkOtp };
