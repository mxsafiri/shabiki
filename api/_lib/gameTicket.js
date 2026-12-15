// Stadium Rush match tickets. The browser gets one from the API (which knows the Shabiki session) and
// hands it to the real-time match server, which runs on another host and can't read Shabiki cookies.
// A ticket is short-lived and signed with AUTH_SECRET, so the match server needs that same secret.
const crypto = require("node:crypto");

const TTL_SECONDS = 120;
const b64 = (s) => Buffer.from(s).toString("base64url");
function sign(payload, secret) {
  const body = b64(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + TTL_SECONDS }));
  const mac = crypto.createHmac("sha256", secret).update("sr-ticket." + body).digest("base64url");
  return body + "." + mac;
}
function verify(ticket, secret) {
  const [body, mac] = String(ticket || "").split(".");
  if (!body || !mac) return null;
  const want = crypto.createHmac("sha256", secret).update("sr-ticket." + body).digest("base64url");
  const a = Buffer.from(mac), b = Buffer.from(want);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let p; try { p = JSON.parse(Buffer.from(body, "base64url").toString("utf8")); } catch { return null; }
  if (!p || typeof p.exp !== "number" || p.exp < Date.now() / 1000) return null;
  return p;
}
module.exports = { sign, verify, TTL_SECONDS };
