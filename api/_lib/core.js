// Shared helpers for the Mashabiki API (Vercel Node functions).
// Files under api/_lib are not routes.
const crypto = require("node:crypto");
const { Pool } = require("pg");

// ---------- Database ----------
// Production (Vercel): node-postgres with Neon's POOLED connection string, and
// attachDatabasePool so Vercel Fluid compute closes idle clients before a function suspends.
// DB_DRIVER=neon-http: Neon's serverless HTTP driver, one query per HTTPS request. Used for
// scripts and tests from places that can't open a Postgres TCP connection.
let pool, http;
const driver = () => process.env.DB_DRIVER === "neon-http" ? "neon-http" : "pg";
function dbUrl() {
  const url = process.env.DATABASE_URL; if (!url) throw httpError(500, "DATABASE_URL is not set");
  // Neon URLs say sslmode=require; pg already treats that as verify-full and warns about it. Say verify-full outright.
  return url.replace(/([?&])sslmode=(prefer|require|verify-ca)(?=&|$)/, "$1sslmode=verify-full");
}
function db() {
  if (!pool) {
    const url = dbUrl();
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
    pool = new Pool({ connectionString: url, max: 5, idleTimeoutMillis: 5000, ssl: local ? false : { rejectUnauthorized: true } });
    try { require("@vercel/functions").attachDatabasePool(pool); } catch { /* not on Vercel */ }
  }
  return pool;
}
function neonHttp() {
  if (!http) { const { neon } = require("@neondatabase/serverless"); http = neon(dbUrl(), { fullResults: true }); }
  return http;
}
async function q(text, params = []) {
  if (driver() === "neon-http") { const r = await neonHttp().query(text, params); return { rows: r.rows, rowCount: r.rowCount }; }
  return db().query(text, params);
}
async function tx(fn) {
  if (driver() === "neon-http") throw new Error("Transactions need the pg driver");
  const client = await db().connect();
  try { await client.query("begin"); const out = await fn(client); await client.query("commit"); return out; }
  catch (e) { await client.query("rollback").catch(() => {}); throw e; }
  finally { client.release(); }
}
async function closeDb() { if (pool) { await pool.end(); pool = null; } }

// ---------- HTTP ----------
function httpError(status, message, extra) { const e = new Error(message); e.status = status; e.extra = extra; return e; }
async function readJson(req) {
  if (req.body && typeof req.body === "object") return req.body;          // Vercel already parsed it
  if (typeof req.body === "string") return JSON.parse(req.body || "{}");
  let raw = ""; for await (const chunk of req) { raw += chunk; if (raw.length > 64 * 1024) throw httpError(413, "Body too large"); }
  try { return raw ? JSON.parse(raw) : {}; } catch { throw httpError(400, "Invalid JSON"); }
}
function send(res, status, data, headers = {}) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(data));
}
// Wrap a handler: method check, JSON errors, no stack traces to clients.
function route(methods) {
  return async (req, res) => {
    try {
      if (!methods[req.method]) return send(res, 405, { error: "Method not allowed" }, { Allow: Object.keys(methods).join(", ") });
      if (req.method !== "GET" && !sameOrigin(req)) return send(res, 403, { error: "Cross-site request blocked" });
      await methods[req.method](req, res);
    } catch (e) {
      if (e.status) return send(res, e.status, { error: e.message, ...(e.extra || {}) });
      if (e.code === "23505") return send(res, 409, { error: "Already exists" });
      console.error(e);
      send(res, 500, { error: "Something went wrong" });
    }
  };
}
// Browsers send Origin on cross-site POSTs; reject ones that don't match our host.
function sameOrigin(req) {
  const origin = req.headers.origin; if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}

// ---------- Client ----------
// The caller's IP, for rate limits. On Vercel, x-real-ip / x-forwarded-for are set by the platform.
function clientIp(req) {
  const h = req.headers || {};
  return String(h["x-real-ip"] || (h["x-forwarded-for"] || "").split(",")[0] || (req.socket && req.socket.remoteAddress) || "").trim() || null;
}

// ---------- Secrets and tokens ----------
const isProd = () => process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";
function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) { if (isProd()) throw httpError(500, "AUTH_SECRET is not set"); return "dev-only-secret-change-me-dev-only-secret"; }
  return s;
}
const hmac = v => crypto.createHmac("sha256", secret()).update(v).digest("hex");
const sha256 = v => crypto.createHash("sha256").update(v).digest("hex");
const randomCode = (alphabet, n) => Array.from(crypto.randomBytes(n), b => alphabet[b % alphabet.length]).join("");
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";   // no 0/O, 1/I

// ---------- Sessions ----------
const COOKIE = "msb_session";
const SESSION_DAYS = 30;
function parseCookies(req) {
  return Object.fromEntries((req.headers.cookie || "").split(";").map(c => c.trim().split("=")).filter(p => p[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join("="))]));
}
function cookie(value, maxAge) {
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${isProd() || process.env.VERCEL ? "; Secure" : ""}`;
}
async function createSession(userId) {
  const token = crypto.randomBytes(32).toString("base64url");
  await q("insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(days => $3))", [sha256(token), userId, SESSION_DAYS]);
  return cookie(token, SESSION_DAYS * 86400);
}
async function currentUser(req) {
  const token = parseCookies(req)[COOKIE]; if (!token) return null;
  const { rows } = await q(
    `select u.id, u.phone, u.is_staff, u.staff_role from sessions s join users u on u.id = s.user_id
     where s.token_hash = $1 and s.expires_at > now()`, [sha256(token)]);
  return rows[0] || null;
}
async function requireUser(req) { const u = await currentUser(req); if (!u) throw httpError(401, "Sign in first"); return u; }
async function endSession(req) {
  const token = parseCookies(req)[COOKIE];
  if (token) await q("delete from sessions where token_hash = $1", [sha256(token)]);
  return cookie("", 0);
}

async function audit(actorId, action, detail = {}) {
  await q("insert into audit_log (actor_id, action, detail) values ($1, $2, $3)", [actorId, action, detail]);
}

module.exports = { db, q, tx, closeDb, driver, httpError, readJson, send, route, clientIp, isProd, secret, hmac, sha256, randomCode, CODE_ALPHABET, createSession, currentUser, requireUser, endSession, audit };
