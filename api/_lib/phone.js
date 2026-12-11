// Phone numbers from the countries Mashabiki signs fans up in. Stored as E.164 (+254712345678).
// Only listed countries are accepted: it keeps sign-up to our markets and stops SMS-pumping fraud to
// expensive destinations. Change the list with PHONE_COUNTRIES=TZ,KE,UG,... (ISO 3166 codes).
const { parsePhoneNumberWithError, getCountryCallingCode } = require("libphonenumber-js");
const { httpError } = require("./core");

const NAMES = {
  TZ: "Tanzania", KE: "Kenya", UG: "Uganda", RW: "Rwanda", BI: "Burundi", CD: "DR Congo", SS: "South Sudan", ET: "Ethiopia",
  SO: "Somalia", ZM: "Zambia", MW: "Malawi", MZ: "Mozambique", ZW: "Zimbabwe", ZA: "South Africa", NG: "Nigeria", GH: "Ghana",
  SN: "Senegal", CI: "Ivory Coast", CM: "Cameroon", MA: "Morocco", EG: "Egypt", DZ: "Algeria", TN: "Tunisia",
};
const DEFAULT = ["TZ", "KE", "UG", "RW", "BI", "CD", "ET", "ZM", "MW", "MZ", "ZA", "NG", "GH", "SN", "CI", "CM", "MA", "EG"];

function allowedCountries() {
  const list = (process.env.PHONE_COUNTRIES || "").split(",").map(s => s.trim().toUpperCase()).filter(Boolean);
  return (list.length ? list : DEFAULT).filter(c => { try { getCountryCallingCode(c); return true; } catch { return false; } });
}
// For the sign-in form: [{ code: "KE", name: "Kenya", dial: "254" }]
const countries = () => allowedCountries().map(code => ({ code, name: NAMES[code] || code, dial: getCountryCallingCode(code) }));

// Accepts 0712 345 678 with a country, or +254712345678 on its own. Returns E.164.
function normPhone(input, country) {
  const raw = String(input || "").trim();
  const allowed = allowedCountries();
  const c = String(country || "").toUpperCase() || (raw.startsWith("+") ? undefined : "TZ");   // old clients sent Tanzanian numbers only
  if (c && !allowed.includes(c)) throw httpError(400, "We don't sign up numbers from that country yet");
  let p;
  try { p = parsePhoneNumberWithError(raw, c); } catch { throw httpError(400, "Enter a valid mobile number"); }
  if (!p.isValid()) throw httpError(400, "Enter a valid mobile number");
  if (!allowed.includes(p.country)) throw httpError(400, "We don't sign up numbers from that country yet");
  return p.number;
}

// +254 ••• 678
function maskPhone(e164) {
  try { const p = parsePhoneNumberWithError(String(e164)); return `+${p.countryCallingCode} ••• ${p.nationalNumber.slice(-3)}`; }
  catch { return "••• " + String(e164).slice(-3); }
}

module.exports = { normPhone, maskPhone, countries, allowedCountries };
