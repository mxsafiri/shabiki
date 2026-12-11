// Passwords: scrypt (built into Node), salted per user. Stored as scrypt$N$r$p$salt$hash.
const crypto = require("node:crypto");
const { httpError } = require("./core");

const N = 16384, R = 8, P = 1, KEYLEN = 64;
const MIN = 8, MAX = 128;
const scrypt = (pw, salt, n, r, p) => new Promise((ok, fail) =>
  crypto.scrypt(pw, salt, KEYLEN, { N: n, r, p, maxmem: 64 * 1024 * 1024 }, (e, key) => (e ? fail(e) : ok(key))));

function checkStrength(pw, handle) {
  pw = String(pw || "");
  if (pw.length < MIN) throw httpError(400, `Password: at least ${MIN} characters`, { field: "password" });
  if (pw.length > MAX) throw httpError(400, `Password: at most ${MAX} characters`, { field: "password" });
  if (handle && pw.toLowerCase().includes(handle.toLowerCase())) throw httpError(400, "Don't use your username in your password", { field: "password" });
  if (/^(.)\1+$/.test(pw) || /^(12345678|password|qwertyui)/i.test(pw)) throw httpError(400, "That password is too easy to guess", { field: "password" });
}

async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(String(pw).normalize("NFKC"), salt, N, R, P);
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${key.toString("base64")}`;
}

// Does the same work even with no stored hash, so a wrong username takes as long as a wrong password
const DUMMY = `scrypt$${N}$${R}$${P}$${Buffer.alloc(16).toString("base64")}$${Buffer.alloc(KEYLEN).toString("base64")}`;
async function verifyPassword(pw, stored) {
  const [alg, n, r, p, salt, hash] = String(stored || DUMMY).split("$");
  if (alg !== "scrypt") return false;
  const key = await scrypt(String(pw || "").normalize("NFKC"), Buffer.from(salt, "base64"), +n, +r, +p);
  const want = Buffer.from(hash, "base64");
  return !!stored && key.length === want.length && crypto.timingSafeEqual(key, want);
}

module.exports = { checkStrength, hashPassword, verifyPassword };
