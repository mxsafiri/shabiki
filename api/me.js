// GET  /api/me → who is signed in (fan profile, partner memberships, staff role)
// POST /api/me { handle, team } → create the fan profile after first sign-in
const { route, send, readJson, q, requireUser, currentUser, httpError, randomCode, CODE_ALPHABET, audit } = require("./_lib/core");
const { maskPhone } = require("./_lib/phone");
const TEAMS = ["yanga", "simba", "azam", "tz", "ke", "ug", "ng", "sn", "ma", "eg", "gh", "ci"];

async function profile(user) {
  const [fan, partners] = await Promise.all([
    q("select handle, team, fan_code, points, credit_fc, pending_fc, created_at from fans where user_id = $1", [user.id]),
    q(`select p.id, p.name, p.city, p.status, m.role from partner_members m join partners p on p.id = m.partner_id where m.user_id = $1`, [user.id]),
  ]);
  return {
    phone: maskPhone(user.phone),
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
    const h = String(handle || "").trim().toLowerCase().replace(/^@/, "");
    if (!/^[a-z0-9_.]{3,16}$/.test(h)) throw httpError(400, "Usernames are 3–16 letters, numbers, _ or .");
    if (!TEAMS.includes(team)) throw httpError(400, "Pick your team");
    const existing = await q("select 1 from fans where user_id = $1", [user.id]);
    if (existing.rows[0]) throw httpError(409, "You already have a fan profile");
    const taken = await q("select 1 from fans where handle = $1", [h]);
    if (taken.rows[0]) throw httpError(409, `@${h} is taken`, { field: "handle" });
    // Fan ID like MSB-7KQ2XD; retry on the rare collision
    for (let i = 0; i < 5; i++) {
      try {
        await q("insert into fans (user_id, handle, team, fan_code, points) values ($1, $2, $3, $4, 50)", [user.id, h, team, "MSB-" + randomCode(CODE_ALPHABET, 6)]);
        break;
      } catch (e) { if (e.code !== "23505" || !/fan_code/.test(e.constraint || "")) throw e; }
    }
    await audit(user.id, "fan.created", { handle: h, team });
    send(res, 201, { signedIn: true, ...(await profile(user)) });
  },
});
