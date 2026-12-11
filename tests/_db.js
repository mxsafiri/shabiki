// Test helpers shared by the API tests. Each test file uses its own phone prefix so files never touch each other's rows.
const { q } = require("../api/_lib/core");

// Remove everything the test phones created, then rewind each claim counter to just after the highest
// number a real card still holds, so test pulls don't use up real claim numbers (Founder №1–3 included).
async function cleanup(phonePrefix) {
  const users = `select id from users where phone like '${phonePrefix}%'`;
  for (const st of [
    `delete from otp_codes where phone like '${phonePrefix}%'`,
    `delete from sessions where user_id in (${users})`,
    `delete from audit_log where actor_id in (${users})`,
    `delete from trades where from_user in (${users}) or to_user in (${users})`,
    `delete from cards where owner_id in (${users}) or first_claimer_id in (${users})`,
    `delete from pack_purchases where user_id in (${users})`,
    `delete from fans where user_id in (${users})`,
    `delete from users where phone like '${phonePrefix}%'`,
    `update claim_counters cc set next_no = coalesce((select max(claim_no) from cards c where c.design_id = cc.design_id and c.rarity = cc.rarity), 0) + 1`,
  ]) await q(st);
}

module.exports = { cleanup };
