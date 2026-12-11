// Sign-in codes: WhatsApp first, SMS fallback, countries, rate limits. Run: npm test (test phones end 71997xxxx)
require("../scripts/env");
Object.assign(process.env, { SMS_PROVIDER: "dev", WHATSAPP_PROVIDER: "dev", OTP_DEV_ECHO: "1", OTP_MAX_PER_IP_HOUR: "1000" });
delete process.env.PHONE_COUNTRIES;
const test = require("node:test");
const assert = require("node:assert");
const http = require("node:http");
const { q, closeDb } = require("../api/_lib/core");
const { cleanup } = require("./_db");

const routes = { "/api/auth/start": "../api/auth/start", "/api/auth/verify": "../api/auth/verify", "/api/auth/countries": "../api/auth/countries", "/api/me": "../api/me" };
const PREFIXES = ["+25571997", "+25471997", "+234803199"];
let server, base;
test.before(async () => {
  server = http.createServer((req, res) => { const r = routes[new URL(req.url, "http://x").pathname]; if (!r) { res.statusCode = 404; return res.end(); } require(r)(req, res); });
  await new Promise(r => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  for (const p of PREFIXES) await cleanup(p);
});
test.after(async () => { server.close(); for (const p of PREFIXES) await cleanup(p); await closeDb(); });

const realFetch = globalThis.fetch;
const call = async (path, { method = "GET", body, headers = {} } = {}) => {
  const r = await realFetch(base + path, { method, headers: { "Content-Type": "application/json", ...headers }, body: body && JSON.stringify(body) });
  return { status: r.status, json: await r.json().catch(() => ({})), cookie: (r.headers.get("set-cookie") || "").split(";")[0] };
};
const start = (body, headers) => call("/api/auth/start", { method: "POST", body, headers });
const channelOf = async phone => (await q("select channel from otp_codes where phone = $1 order by created_at desc limit 1", [phone])).rows[0].channel;

test("countries list includes the host nations and how codes can be sent", async () => {
  const r = await call("/api/auth/countries");
  assert.equal(r.status, 200);
  const codes = r.json.countries.map(c => c.code);
  for (const c of ["TZ", "KE", "UG", "NG"]) assert.ok(codes.includes(c), c);
  assert.deepEqual(r.json.countries.find(c => c.code === "KE"), { code: "KE", name: "Kenya", dial: "254" });
  assert.deepEqual(r.json.channels, ["whatsapp", "sms"]);
});

test("WhatsApp by default; Kenyan and Nigerian numbers in local or + format", async () => {
  const ke = await start({ country: "KE", phone: "0719 970 001" });
  assert.equal(ke.status, 200); assert.equal(ke.json.channel, "whatsapp"); assert.equal(ke.json.to, "+254 ••• 001");
  assert.equal(await channelOf("+254719970001"), "whatsapp");
  const ng = await start({ phone: "+2348031997002" });
  assert.equal(ng.status, 200); assert.equal(ng.json.to, "+234 ••• 002");
  const v = await call("/api/auth/verify", { method: "POST", body: { country: "KE", phone: "+254719970001", code: ke.json.devCode } });
  assert.equal(v.status, 200); assert.equal(v.json.needsProfile, true);
  const { rows } = await q("select phone from users where phone = '+254719970001'"); assert.equal(rows.length, 1, "stored as E.164");
});

test("rejects invalid numbers and countries we don't sign up yet", async () => {
  assert.equal((await start({ country: "KE", phone: "12345" })).status, 400);
  assert.equal((await start({ country: "US", phone: "2015550123" })).status, 400);
  assert.equal((await start({ phone: "+12015550123" })).status, 400, "a + number from an unlisted country");
  process.env.PHONE_COUNTRIES = "TZ";
  try { assert.equal((await start({ country: "KE", phone: "0719970009" })).status, 400); }
  finally { delete process.env.PHONE_COUNTRIES; }
});

test("SMS on request; either recent code signs in", async () => {
  const phone = "0719970003";
  const wa = await start({ country: "TZ", phone });
  const sms = await start({ country: "TZ", phone, channel: "sms" });
  assert.equal(sms.json.channel, "sms"); assert.equal(await channelOf("+255719970003"), "sms");
  const late = await call("/api/auth/verify", { method: "POST", body: { country: "TZ", phone, code: wa.json.devCode } });
  assert.equal(late.status, 200, "the earlier WhatsApp code still works");
  const reuse = await call("/api/auth/verify", { method: "POST", body: { country: "TZ", phone, code: sms.json.devCode } });
  assert.equal(reuse.status, 400, "signing in uses up every open code");
});

test("falls back to SMS when WhatsApp isn't set up, refuses when nothing is", async () => {
  process.env.WHATSAPP_PROVIDER = "off";
  try {
    const r = await start({ country: "TZ", phone: "0719970004" });
    assert.equal(r.status, 200); assert.equal(r.json.channel, "sms"); assert.deepEqual(r.json.channels, ["sms"]);
    process.env.SMS_PROVIDER = "off";
    assert.equal((await start({ country: "TZ", phone: "0719970005" })).status, 503);
  } finally { process.env.WHATSAPP_PROVIDER = "dev"; process.env.SMS_PROVIDER = "dev"; }
});

test("Meta Cloud API: authentication template with the code in body and copy button; SMS if Meta fails", async () => {
  Object.assign(process.env, { WHATSAPP_PROVIDER: "meta", WHATSAPP_TOKEN: "test-token", WHATSAPP_PHONE_NUMBER_ID: "1234567890", WHATSAPP_TEMPLATE: "mashabiki_login" });
  const sent = []; let fail = false;
  globalThis.fetch = async (url, opts) => {
    if (String(url).startsWith("https://graph.facebook.com/")) {
      sent.push({ url: String(url), opts });
      return new Response(JSON.stringify(fail ? { error: { code: 131026, message: "Message undeliverable" } } : { messages: [{ id: "wamid.test" }] }), { status: fail ? 400 : 200 });
    }
    return realFetch(url, opts);
  };
  try {
    const r = await start({ country: "KE", phone: "0719970006" });
    assert.equal(r.status, 200); assert.equal(r.json.channel, "whatsapp");
    assert.equal(sent.length, 1);
    assert.equal(sent[0].url, "https://graph.facebook.com/v23.0/1234567890/messages");
    assert.equal(sent[0].opts.headers.Authorization, "Bearer test-token");
    const body = JSON.parse(sent[0].opts.body);
    assert.equal(body.messaging_product, "whatsapp"); assert.equal(body.to, "254719970006"); assert.equal(body.type, "template");
    assert.equal(body.template.name, "mashabiki_login"); assert.equal(body.template.language.code, "en");
    assert.deepEqual(body.template.components, [
      { type: "body", parameters: [{ type: "text", text: r.json.devCode }] },
      { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: r.json.devCode }] },
    ]);
    fail = true;
    const fb = await start({ country: "KE", phone: "0719970007" });
    assert.equal(fb.status, 200); assert.equal(fb.json.channel, "sms", "WhatsApp failed, SMS sent instead");
    assert.equal(await channelOf("+254719970007"), "sms");
  } finally {
    globalThis.fetch = realFetch;
    for (const k of ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_TEMPLATE"]) delete process.env[k];
    process.env.WHATSAPP_PROVIDER = "dev";
  }
});

test("Africa's Talking: a 201 with a failed recipient status is an error, not a sent code", async () => {
  Object.assign(process.env, { WHATSAPP_PROVIDER: "off", SMS_PROVIDER: "africastalking", AT_USERNAME: "shabiki", AT_API_KEY: "test-key" });
  const sent = []; let rec;
  globalThis.fetch = async (url, opts) => {
    if (String(url).startsWith("https://api.africastalking.com/")) {
      sent.push({ url: String(url), opts });
      return new Response(JSON.stringify({ SMSMessageData: { Message: "Sent to 0/1", Recipients: [rec] } }), { status: 201 });
    }
    return realFetch(url, opts);
  };
  try {
    rec = { statusCode: 101, number: "+255719970008", status: "Success", cost: "TZS 25.0000", messageId: "ATX1" };
    const ok = await start({ country: "TZ", phone: "0719970008" });
    assert.equal(ok.status, 200); assert.equal(ok.json.channel, "sms");
    assert.equal(sent[0].url, "https://api.africastalking.com/version1/messaging");
    assert.equal(sent[0].opts.headers.apiKey, "test-key");
    const form = new URLSearchParams(String(sent[0].opts.body));
    assert.equal(form.get("username"), "shabiki"); assert.equal(form.get("to"), "+255719970008"); assert.equal(form.get("from"), null);
    rec = { statusCode: 405, number: "+255719970009", status: "InsufficientBalance", cost: "0", messageId: "None" };
    const bad = await start({ country: "TZ", phone: "0719970009" });
    assert.equal(bad.status, 502); assert.match(bad.json.error, /Couldn't send the SMS/);
  } finally {
    globalThis.fetch = realFetch;
    for (const k of ["AT_USERNAME", "AT_API_KEY"]) delete process.env[k];
    process.env.WHATSAPP_PROVIDER = "dev"; process.env.SMS_PROVIDER = "dev";
  }
});

test("rate limit per network", async () => {
  process.env.OTP_MAX_PER_IP_HOUR = "2";
  const ip = { "X-Real-IP": "203.0.113.77" };
  try {
    assert.equal((await start({ country: "TZ", phone: "0719970011" }, ip)).status, 200);
    assert.equal((await start({ country: "TZ", phone: "0719970012" }, ip)).status, 200);
    assert.equal((await start({ country: "TZ", phone: "0719970013" }, ip)).status, 429);
    assert.equal((await start({ country: "TZ", phone: "0719970013" }, { "X-Real-IP": "203.0.113.78" })).status, 200, "other networks unaffected");
  } finally { process.env.OTP_MAX_PER_IP_HOUR = "1000"; }
});
