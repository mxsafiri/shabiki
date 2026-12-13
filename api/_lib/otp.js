// One-time sign-in codes (fans, partners and staff all sign in by phone).
// Sent by WhatsApp first (Meta Cloud API, authentication template); SMS is the fallback for fans without
// WhatsApp, or when the WhatsApp send fails. Only a hash of each code is stored.
const crypto = require("node:crypto");
const { q, hmac, httpError, isProd } = require("./core");

const TTL_MIN = 5, MAX_ATTEMPTS = 5, MAX_PER_PHONE_10_MIN = 3;
const maxPerIpHour = () => Number(process.env.OTP_MAX_PER_IP_HOUR || 20);
const CHANNELS = ["whatsapp", "sms"];

// ---------- Providers ----------
const env = (k) => String(process.env[k] || "").trim();
const whatsappProvider = () => env("WHATSAPP_PROVIDER").toLowerCase().replace(/[^a-z]/g, "") || "off";   // "meta" in production, "dev" locally
const smsProvider = () => env("SMS_PROVIDER").toLowerCase().replace(/[^a-z]/g, "") || "off";             // "africastalking" in production, "dev" locally
const NEEDS = { meta: ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_TEMPLATE"], africastalking: ["AT_USERNAME", "AT_API_KEY"] };

// Why a channel can or can't send, by setting NAME only (never values): shown on /api/health.
function channelStatus(channel) {
  const key = channel === "whatsapp" ? "WHATSAPP_PROVIDER" : "SMS_PROVIDER";
  const p = channel === "whatsapp" ? whatsappProvider() : smsProvider();
  const known = channel === "whatsapp" ? ["meta", "dev"] : ["africastalking", "dev"];
  if (p === "off") return { ready: false, problem: `${key} is not set` };
  if (!known.includes(p)) return { ready: false, problem: `${key} should be ${known[0]}` };
  if (p === "dev") return isProd() ? { ready: false, problem: `${key}=dev only works locally` } : { ready: true, provider: "dev" };
  const missing = NEEDS[p].filter((k) => !env(k));
  return missing.length ? { ready: false, provider: p, problem: `missing ${missing.join(", ")}` } : { ready: true, provider: p };
}
const ready = (channel) => channelStatus(channel).ready;
const availableChannels = () => CHANNELS.filter(ready);

// Meta Cloud API: an approved "Authentication" template with a copy-code button.
// The code goes in the body and again in the button (Meta requires both).
async function sendWhatsApp(phone, code) {
  if (whatsappProvider() === "dev") { console.log(`[whatsapp:dev] to ${phone}: *${code}* is your verification code.`); return; }
  const version = env("WHATSAPP_API_VERSION") || "v23.0";
  const r = await fetch(`https://graph.facebook.com/${version}/${env("WHATSAPP_PHONE_NUMBER_ID")}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env("WHATSAPP_TOKEN")}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp", recipient_type: "individual", to: phone.replace(/^\+/, ""), type: "template",
      template: {
        name: env("WHATSAPP_TEMPLATE"), language: { code: env("WHATSAPP_TEMPLATE_LANG") || "en" },
        components: [
          { type: "body", parameters: [{ type: "text", text: code }] },
          { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: code }] },
        ],
      },
    }),
  });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    console.error("WhatsApp send failed", r.status, JSON.stringify(err.error || err).slice(0, 300));
    throw httpError(502, "Couldn't send the WhatsApp message");
  }
}

async function sendSms(phone, text) {
  if (smsProvider() === "dev") { console.log(`[sms:dev] to ${phone}: ${text}`); return; }
  const body = new URLSearchParams({ username: env("AT_USERNAME") || "", to: phone, message: text });
  if (env("AT_SENDER_ID")) body.set("from", env("AT_SENDER_ID"));
  const host = env("AT_USERNAME") === "sandbox" ? "api.sandbox.africastalking.com" : "api.africastalking.com";
  const r = await fetch(`https://${host}/version1/messaging`, {
    method: "POST",
    headers: { apiKey: env("AT_API_KEY") || "", Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const raw = await r.text().catch(() => "");
  if (!r.ok) { console.error("SMS failed", r.status, raw.slice(0, 300)); throw httpError(502, "Couldn't send the SMS. Try again."); }
  // Africa's Talking answers 201 even when it won't deliver: the real result is per recipient.
  // 100 Processed, 101 Sent, 102 Queued are fine; anything else (e.g. 405 InsufficientBalance, 402 InvalidSenderId,
  // 406 UserInBlacklist, 409 DoNotDisturbRejection, 407 CouldNotRoute) means the fan gets nothing.
  let data = null; try { data = JSON.parse(raw); } catch { /* not JSON */ }
  const m = data && data.SMSMessageData, rec = m && m.Recipients && m.Recipients[0];
  const ok = rec && [100, 101, 102].includes(Number(rec.statusCode));
  const where = require("./phone").maskPhone(phone);
  if (!ok) {
    console.error("SMS not accepted", JSON.stringify({ to: where, status: rec && rec.status, statusCode: rec && rec.statusCode, message: m && m.Message, body: data ? undefined : raw.slice(0, 200) }));
    throw httpError(502, rec && Number(rec.statusCode) === 403 ? "That number can't get SMS. Check it and try again." : "Couldn't send the SMS. Try again in a minute.");
  }
  console.log("SMS sent", JSON.stringify({ to: where, status: rec.status, cost: rec.cost, messageId: rec.messageId }));
}

// Send by the channel asked for; if WhatsApp isn't set up or its send fails, fall back to SMS. Returns the channel used.
async function deliver(phone, code, wanted) {
  const order = (wanted === "sms" ? ["sms", "whatsapp"] : ["whatsapp", "sms"]).filter(ready);
  if (!order.length) throw httpError(503, "Sign-in codes aren't set up yet. Try again soon.");
  if (wanted === "sms" && order[0] !== "sms") throw httpError(503, "SMS codes aren't available. Use WhatsApp.");
  let lastErr;
  for (const ch of order) {
    try {
      if (ch === "whatsapp") await sendWhatsApp(phone, code);
      else await sendSms(phone, `Your Mashabiki code is ${code}. It expires in ${TTL_MIN} minutes. Don't share it.`);
      return ch;
    } catch (e) { lastErr = e; if (wanted === "sms") break; }   // asked for SMS: don't switch to WhatsApp silently
  }
  throw lastErr;
}

// ---------- Codes ----------
async function startOtp(phone, { channel = "whatsapp", ip = null, purpose = "login" } = {}) {
  if (!CHANNELS.includes(channel)) throw httpError(400, "Choose WhatsApp or SMS");
  const { rows } = await q("select count(*)::int as n from otp_codes where phone = $1 and created_at > now() - interval '10 minutes'", [phone]);
  if (rows[0].n >= MAX_PER_PHONE_10_MIN) throw httpError(429, "Too many codes. Wait 10 minutes and try again.");
  if (ip) {
    const r = await q("select count(*)::int as n from otp_codes where ip = $1 and created_at > now() - interval '1 hour'", [ip]);
    if (r.rows[0].n >= maxPerIpHour()) throw httpError(429, "Too many codes from this network. Try again later.");
  }
  const code = String(crypto.randomInt(0, 1e6)).padStart(6, "0");
  const { rows: ins } = await q(
    "insert into otp_codes (phone, code_hash, purpose, channel, ip, expires_at) values ($1, $2, $3, $4, $5, now() + make_interval(mins => $6)) returning id",
    [phone, hmac(`${phone}:${code}`), purpose, channel, ip, TTL_MIN]);
  const used = await deliver(phone, code, channel);
  if (used !== channel) await q("update otp_codes set channel = $2 where id = $1", [ins[0].id, used]);
  // Local testing only: hand the code back so no message is needed
  const echo = !isProd() && process.env.OTP_DEV_ECHO === "1" ? { devCode: code } : {};
  return { channel: used, channels: availableChannels(), ...echo };
}

// Any code sent in the last few minutes works (a WhatsApp code that arrives after the SMS one still counts).
async function checkOtp(phone, code, purpose = "login") {
  if (!/^\d{6}$/.test(String(code || ""))) throw httpError(400, "Enter the 6-digit code");
  const { rows } = await q(
    `select id, code_hash, attempts from otp_codes where phone = $1 and purpose = $2 and used_at is null and expires_at > now()
     order by created_at desc limit ${MAX_PER_PHONE_10_MIN}`, [phone, purpose]);
  if (!rows.length) throw httpError(400, "Code expired. Ask for a new one.");
  if (rows[0].attempts >= MAX_ATTEMPTS) throw httpError(429, "Too many wrong tries. Ask for a new code.");
  const want = Buffer.from(hmac(`${phone}:${code}`));
  const hit = rows.find(r => crypto.timingSafeEqual(Buffer.from(r.code_hash), want));
  if (!hit) {
    await q("update otp_codes set attempts = attempts + 1 where id = any($1::bigint[])", [rows.map(r => r.id)]);
    throw httpError(400, "That code isn't right");
  }
  await q("update otp_codes set used_at = now() where phone = $1 and purpose = $2 and used_at is null", [phone, purpose]);
}

module.exports = { startOtp, checkOtp, availableChannels, channelStatus };
