// Fan profiles: usernames, teams and Fan IDs, shared by sign-up and /api/me
const { q, httpError, randomCode, CODE_ALPHABET } = require("./core");

// Ligi Kuu clubs and nations; the same ids as roster.js and the games' side catalogue
const TEAMS = ["yanga", "simba", "azam", "singida", "tra", "jkt", "pamba", "coastal", "dodoma", "namungo", "mashujaa", "fountain", "mbeya", "geita", "kagera", "polisi",
  "tz", "ke", "ug", "ng", "sn", "ma", "eg", "gh", "za", "cm", "ci"];
const HANDLE_RE = /^[a-z0-9_.]{3,16}$/;
const normHandle = (h) => String(h || "").trim().toLowerCase().replace(/^@/, "");
function checkHandle(h) { if (!HANDLE_RE.test(h)) throw httpError(400, "Usernames are 3–16 letters, numbers, _ or .", { field: "handle" }); }
function checkTeam(t) { if (!TEAMS.includes(t)) throw httpError(400, "Pick your team", { field: "team" }); }

// Runs `sql` with a fresh Fan ID (MSB-7KQ2XD) as its last parameter; retries on the rare collision.
// A username taken in the meantime becomes a 409 on the handle field.
async function withFanCode(sql, params, handle) {
  for (let i = 0; i < 5; i++) {
    try { return await q(sql, [...params, "MSB-" + randomCode(CODE_ALPHABET, 6)]); }
    catch (e) {
      if (e.code !== "23505") throw e;
      const what = `${e.constraint || ""} ${e.detail || ""} ${e.message || ""}`;
      if (/handle/.test(what)) throw httpError(409, `@${handle} is taken`, { field: "handle" });
      if (!/fan_code/.test(what)) throw e;
    }
  }
  throw httpError(500, "Couldn't create your Fan ID. Try again.");
}

module.exports = { TEAMS, HANDLE_RE, normHandle, checkHandle, checkTeam, withFanCode };
