// GET  /api/me → who is signed in (fan profile, partner memberships, staff role)
// POST /api/me { handle, team } → create the fan profile after first sign-in
const { route, send, readJson, q, requireUser, currentUser, httpError, audit } = require("./_lib/core");
const { normHandle, checkHandle, checkTeam, withFanCode } = require("./_lib/fans");
const { maskPhone } = require("./_lib/phone");

async function profile(user) {
  const [fan, partners] = await Promise.all([
    q("select handle, team, fan_code, points, credit_fc, pending_fc, created_at from fans where user_id = $1", [user.id]),
    q(`select p.id, p.name, p.city, p.status, m.role from partner_members m join partners p on p.id = m.partner_id where m.user_id = $1`, [user.id]),
  ]);
  return {
    phone: user.phone ? maskPhone(user.phone) : null,
    fan: fan.rows[0] || null,
    partners: partners.rows,
    staff: user.is_staff ? { role: user.staff_role } : null,
  };
}

module.exports = route({
  GET: async (req, res) => {
    const user = await currentUser(req);
    send(res, 200, user ? { signedIn: true, ...(await profile(user)) } : { signedIn: false });
  },
  POST: async (req, res) => {
    const user = await requireUser(req);
    const { handle, team } = await readJson(req);
    const h = normHandle(handle);
    checkHandle(h); checkTeam(team);
    const existing = await q("select 1 from fans where user_id = $1", [user.id]);
    if (existing.rows[0]) throw httpError(409, "You already have a fan profile");
    const taken = await q("select 1 from fans where handle = $1", [h]);
    if (taken.rows[0]) throw httpError(409, `@${h} is taken`, { field: "handle" });
    await withFanCode("insert into fans (user_id, handle, team, points, fan_code) values ($1, $2, $3, 50, $4)", [user.id, h, team], h);
    await audit(user.id, "fan.created", { handle: h, team });
    send(res, 201, { signedIn: true, ...(await profile(user)) });
  },
});
