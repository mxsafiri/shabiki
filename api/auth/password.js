// POST /api/auth/password
//   { mode: "signup", handle, password, team } → creates the account and fan profile, signs in
//   { mode: "login",  handle, password }       → signs in
// Usernames are unique; passwords are scrypt-hashed. Wrong tries are limited per username and per network.
const { route, send, readJson, q, createSession, clientIp, httpError, audit } = require("../_lib/core");
const { normHandle, checkHandle, checkTeam, withFanCode } = require("../_lib/fans");
const { checkStrength, hashPassword, verifyPassword } = require("../_lib/password");

const MAX_FAILS_PER_HANDLE = 10, MAX_FAILS_PER_IP = 30;   // per 15 minutes
const maxSignupsPerIpHour = () => Number(process.env.SIGNUPS_MAX_PER_IP_HOUR || 20);

const record = (kind, handle, ip, ok) =>
  q("insert into login_attempts (kind, handle, ip, ok) values ($1, $2, $3, $4)", [kind, handle, ip, ok]);

async function signup(body, ip) {
  const handle = normHandle(body.handle);
  checkHandle(handle); checkTeam(body.team); checkStrength(body.password, handle);
  if (ip) {
    const { rows } = await q("select count(*)::int as n from login_attempts where kind = 'signup' and ip = $1 and created_at > now() - interval '1 hour'", [ip]);
    if (rows[0].n >= maxSignupsPerIpHour()) throw httpError(429, "Too many new accounts from this network. Try again later.");
  }
  const taken = await q("select 1 from fans where handle = $1", [handle]);
  if (taken.rows[0]) throw httpError(409, `@${handle} is taken`, { field: "handle" });
  const hash = await hashPassword(body.password);
  // One statement, so the user and the fan profile are created together or not at all
  const { rows } = await withFanCode(
    `with u as (insert into users (password_hash) values ($1) returning id)
     insert into fans (user_id, handle, team, points, fan_code) select id, $2, $3, 50, $4 from u returning user_id`,
    [hash, handle, body.team], handle);
  await record("signup", handle, ip, true);
  await audit(rows[0].user_id, "fan.created", { handle, team: body.team, via: "password" });
  return rows[0].user_id;
}

async function login(body, ip) {
  const handle = normHandle(body.handle);
  if (!handle || !body.password) throw httpError(400, "Enter your username and password");
  const { rows: [f] } = await q(
    `select count(*) filter (where handle = $1)::int as by_handle, count(*) filter (where ip = $2)::int as by_ip
     from login_attempts where kind = 'login' and not ok and created_at > now() - interval '15 minutes' and (handle = $1 or ip = $2)`,
    [handle, ip]);
  if (f.by_handle >= MAX_FAILS_PER_HANDLE || f.by_ip >= MAX_FAILS_PER_IP) throw httpError(429, "Too many wrong tries. Wait 15 minutes and try again.");
  const { rows } = await q("select u.id, u.password_hash from fans f join users u on u.id = f.user_id where f.handle = $1", [handle]);
  const ok = await verifyPassword(body.password, rows[0] && rows[0].password_hash);
  await record("login", handle, ip, ok);
  if (!ok) throw httpError(401, "Wrong username or password");
  return rows[0].id;
}

module.exports = route({
  POST: async (req, res) => {
    const body = await readJson(req), ip = clientIp(req);
    let userId;
    if (body.mode === "signup") userId = await signup(body, ip);
    else if (body.mode === "login") userId = await login(body, ip);
    else throw httpError(400, "mode must be signup or login");
    const setCookie = await createSession(userId);
    send(res, body.mode === "signup" ? 201 : 200, { signedIn: true }, { "Set-Cookie": setCookie });
  },
});
