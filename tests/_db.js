// Test helpers shared by the API tests. Each test file uses its own phone prefix so files never touch each other's rows.
const { q } = require("../api/_lib/core");

// Remove everything the test phones created, then rewind each claim counter to just after the highest
// number a real card still holds, so test pulls don't use up real claim numbers (Founder №1–3 included).
async function cleanup(phonePrefix) {
  await cleanupUsers(`select id from users where phone like '${phonePrefix}%'`, `delete from otp_codes where phone like '${phonePrefix}%'`);
}
// Accounts made with a username and password have no phone: find them by username prefix (e.g. "zzt_")
async function cleanupHandles(handlePrefix) {
  const like = handlePrefix.replace(/_/g, "\\_") + "%";
  const ids = (await q("select user_id from fans where handle like $1", [like])).rows.map(r => r.user_id);
  await q("delete from login_attempts where handle like $1", [like]);
  if (ids.length) await cleanupUsers(`select id from users where id in (${ids.map(i => `'${i}'`).join(",")})`);
}
async function cleanupUsers(users, ...first) {
  for (const st of [
    ...first,
    `delete from sessions where user_id in (${users})`,
    `delete from audit_log where actor_id in (${users})`,
    `delete from trades where from_user in (${users}) or to_user in (${users})`,
    `delete from cards where owner_id in (${users}) or first_claimer_id in (${users})`,
    `delete from ticket_wins where user_id in (${users})`,
    `delete from pack_purchases where user_id in (${users})`,
    `delete from fans where user_id in (${users})`,
    `delete from users where id in (${users})`,
    `update claim_counters cc set next_no = coalesce((select max(claim_no) from cards c where c.design_id = cc.design_id and c.rarity = cc.rarity), 0) + 1`,
  ]) await q(st);
}

module.exports = { cleanup, cleanupHandles };
