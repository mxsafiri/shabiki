// Packs and cards: the server rolls every pull and hands out claim numbers.
const crypto = require("node:crypto");
const { q, httpError, isProd } = require("./core");

const RARITIES = ["common", "rare", "epic", "legendary"];
const MINT = { common: 10000, rare: 2000, epic: 500, legendary: 100 };   // edition size per design + rarity
const PTS_PER_CARD = 50;
const FC_PER_TZS = 1;
const PACKS = {
  free:    { price: 0,    cards: 1, odds: [80, 17, 3, 0] },
  starter: { price: 500,  cards: 2, odds: [70, 24, 5, 1] },
  pro:     { price: 2000, cards: 3, odds: [50, 35, 12, 3] },
  legend:  { price: 5000, cards: 5, odds: [30, 40, 22, 8], guarantee: "epic" },
};

// Chance a pack holds a match ticket, in basis points (100 = 1%)
const TICKET_BP = { free: 20, starter: 50, pro: 150, legend: 400 };
const TICKET_POOL = "match-1000";

function rollRarity(odds) {
  let n = crypto.randomInt(0, 10000) / 100;
  for (let i = 0; i < odds.length; i++) if ((n -= odds[i]) < 0) return RARITIES[i];
  return "common";
}
function shuffle(a) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(0, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// The free pack resets at midnight in Tanzania (UTC+3)
const tzDay = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
const freeRef = userId => `free:${userId}:${tzDay()}`;

// Paid packs need mobile money. Until it's wired in, outside production a pack is recorded as a test payment.
function payment(pack) {
  if (pack.price === 0) return null;
  if (isProd() || process.env.PAYMENTS === "off") throw httpError(402, "Paid packs open when mobile money goes live. Your daily free pack is ready.");
  return { provider: "test", status: "paid" };
}

// Take the next claim number for a design + rarity. One UPDATE, so two fans can never get the same number.
async function claimNumber(designId, rarity) {
  const { rows } = await q(
    "update claim_counters set next_no = next_no + 1 where design_id = $1 and rarity = $2 and next_no <= $3 returning next_no - 1 as claim_no",
    [designId, rarity, MINT[rarity]]);
  return rows[0] ? rows[0].claim_no : null;
}

async function pullCard(userId, rarity, designs, source) {
  // If an edition has sold out, try the other designs, then the next rarity down
  for (let r = RARITIES.indexOf(rarity); r >= 0; r--) {
    for (const d of shuffle(designs)) {
      const no = await claimNumber(d, RARITIES[r]);
      if (no == null) continue;
      const { rows } = await q(
        `insert into cards (design_id, rarity, claim_no, owner_id, first_claimer_id, source) values ($1, $2, $3, $4, $4, $5) returning id`,
        [d, RARITIES[r], no, userId, source]);
      return rows[0].id;
    }
  }
  throw httpError(409, "Every edition is sold out");
}

async function openPack(userId, packId) {
  const pack = PACKS[packId]; if (!pack) throw httpError(400, "Unknown pack");
  const fan = await q("select 1 from fans where user_id = $1", [userId]);
  if (!fan.rows[0]) throw httpError(409, "Create your fan profile first");
  const pay = payment(pack);
  let purchase;
  try {
    purchase = await q(`insert into pack_purchases (user_id, pack_type, amount_tzs, status, provider, provider_ref, paid_at) values ($1, $2, $3, $4, $5, $6, now()) returning id`,
      [userId, packId, pack.price, pay ? pay.status : "paid", pay ? pay.provider : "free", pay ? null : freeRef(userId)]);
  } catch (e) {
    if (e.code === "23505") throw httpError(409, "Your free pack is used. Come back tomorrow.");
    throw e;
  }
  const rarities = Array.from({ length: pack.cards }, () => rollRarity(pack.odds));
  if (pack.guarantee && !rarities.some(r => RARITIES.indexOf(r) >= RARITIES.indexOf(pack.guarantee))) rarities[rarities.length - 1] = pack.guarantee;
  const designs = (await q("select id from artifact_designs")).rows.map(r => r.id);
  const ids = [];
  for (const r of rarities) ids.push(await pullCard(userId, r, designs, pack.price ? "pack" : "free_pack"));
  const f = await q("update fans set points = points + $2, pending_fc = pending_fc + $3 where user_id = $1 returning points, pending_fc, credit_fc",
    [userId, PTS_PER_CARD * ids.length, pack.price * FC_PER_TZS]);
  const ticket = await rollTicket(userId, packId, purchase.rows[0].id);
  return { ticket, cards: await cardsFor(userId, ids), points: f.rows[0].points, pendingFc: f.rows[0].pending_fc, creditFc: f.rows[0].credit_fc };
}

// Before the ticket tables are migrated, packs work as before with no tickets
const noTable = e => { if (e.code === "42P01") return { rows: [] }; throw e; };

// One UPDATE takes a ticket from the pool, so it can never hand out more than it holds
async function rollTicket(userId, packId, purchaseId, bp = TICKET_BP[packId] || 0) {
  if (crypto.randomInt(0, 10000) >= bp) return null;
  const { rows } = await q("update ticket_pools set remaining = remaining - 1 where id = $1 and status = 'live' and remaining > 0 returning title",
    [TICKET_POOL]).catch(noTable);
  if (!rows[0]) return null;
  const part = () => crypto.randomBytes(3).toString("hex").toUpperCase().slice(0, 4);
  const code = `TIX-${part()}-${part()}`;
  await q("insert into ticket_wins (code, pool_id, user_id, purchase_id) values ($1, $2, $3, $4)", [code, TICKET_POOL, userId, purchaseId]);
  return { code, title: rows[0].title };
}

async function ticketPool() {
  const { rows } = await q("select title, total, remaining, status from ticket_pools where id = $1", [TICKET_POOL]).catch(noTable);
  return rows[0] || null;
}

async function cardsFor(userId, ids) {
  const { rows } = await q(
    `select c.id, c.design_id, c.rarity, c.claim_no, c.claimed_at, c.first_claimer_id = c.owner_id as first_claim, f.handle as first_claimer,
            1 + (select count(*)::int from trades t where t.give_card = c.id and t.status = 'accepted') as owners
     from cards c left join fans f on f.user_id = c.first_claimer_id
     where c.owner_id = $1 ${ids ? "and c.id = any($2::uuid[])" : ""}
     order by c.claimed_at desc, c.claim_no`, ids ? [userId, ids] : [userId]);
  return rows;
}

async function freeAvailable(userId) {
  const { rows } = await q("select 1 from pack_purchases where provider_ref = $1", [freeRef(userId)]);
  return !rows[0];
}

module.exports = { PACKS, TICKET_BP, TICKET_POOL, openPack, rollTicket, ticketPool, cardsFor, freeAvailable };
