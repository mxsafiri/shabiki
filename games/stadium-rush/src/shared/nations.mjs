// Nation catalogue for Stadium Rush. Add or remove nations here (and on the server through the
// same file). Colours are flag colours; kits are original designs in those colours, not official kits.
// flag: simple geometric description drawn by flags.mjs (stripes + optional emblem).
export const NATIONS = [
  { code: "tz", name: "Tanzania", short: "TAN", kit: ["#1eb53a", "#00a3dd", "#fcd116"], flag: { type: "diag", colors: ["#1eb53a", "#fcd116", "#000000", "#fcd116", "#00a3dd"] } },
  { code: "ke", name: "Kenya", short: "KEN", kit: ["#bb0000", "#006600", "#ffffff"], flag: { type: "h", colors: ["#000000", "#ffffff", "#bb0000", "#ffffff", "#006600"], weights: [6, 1, 6, 1, 6], emblem: "shield" } },
  { code: "ug", name: "Uganda", short: "UGA", kit: ["#fcdc04", "#d90000", "#000000"], flag: { type: "h", colors: ["#000000", "#fcdc04", "#d90000", "#000000", "#fcdc04", "#d90000"], emblem: "circle" } },
  { code: "ng", name: "Nigeria", short: "NGA", kit: ["#008751", "#ffffff", "#008751"], flag: { type: "v", colors: ["#008751", "#ffffff", "#008751"] } },
  { code: "gh", name: "Ghana", short: "GHA", kit: ["#ffffff", "#000000", "#fcd116"], flag: { type: "h", colors: ["#ce1126", "#fcd116", "#006b3f"], emblem: "star" } },
  { code: "za", name: "South Africa", short: "RSA", kit: ["#ffb612", "#007a4d", "#ffffff"], flag: { type: "za" } },
  { code: "ma", name: "Morocco", short: "MAR", kit: ["#c1272d", "#006233", "#ffffff"], flag: { type: "solid", colors: ["#c1272d"], emblem: "pentagram" } },
  { code: "sn", name: "Senegal", short: "SEN", kit: ["#ffffff", "#00853f", "#fdef42"], flag: { type: "v", colors: ["#00853f", "#fdef42", "#e31b23"], emblem: "star-green" } },
  { code: "eg", name: "Egypt", short: "EGY", kit: ["#ce1126", "#000000", "#ffffff"], flag: { type: "h", colors: ["#ce1126", "#ffffff", "#000000"], emblem: "gold-dot" } },
  { code: "cm", name: "Cameroon", short: "CMR", kit: ["#007a5e", "#ce1126", "#fcd116"], flag: { type: "v", colors: ["#007a5e", "#ce1126", "#fcd116"], emblem: "star-yellow" } },
];
for (const n of NATIONS) n.type = "nation";

// Ligi Kuu 2026/27: the 16 clubs, as fan groups. Club colours only, on our own original kits:
// no crests, official kits or league marks. Colours are a first pass for the team to confirm.
const club = (code, name, short, c1, c2, c3 = "#ffffff") =>
  ({ code, name, short, type: "club", kit: [c1, c2, c3], flag: { type: "h", colors: [c1, c2, c1] } });
export const CLUBS = [
  club("yanga", "Young Africans", "YANGA", "#0a7d38", "#f6d200"),
  club("simba", "Simba", "SIMBA", "#c8102e", "#ffffff", "#c8102e"),
  club("azam", "Azam", "AZAM", "#0b4ea2", "#6fb6ff"),
  club("singida", "Singida Black Stars", "SINGIDA", "#111111", "#e0b000"),
  club("tra", "TRA United", "TRA", "#0a3a8a", "#ffd400"),
  club("jkt", "JKT Tanzania", "JKT", "#3d5a1e", "#d4c38a"),
  club("pamba", "Pamba Jiji", "PAMBA", "#2a9fd6", "#ffffff"),
  club("coastal", "Coastal Union", "COASTAL", "#7a1020", "#ffffff"),
  club("dodoma", "Dodoma Jiji", "DODOMA", "#1d5fbf", "#ff8a00"),
  club("namungo", "Namungo", "NAMUNGO", "#e4232b", "#111111"),
  club("mashujaa", "Mashujaa", "MASHUJAA", "#1f8a4c", "#111111"),
  club("fountain", "Fountain Gate", "FOUNTAIN", "#5b2a86", "#ffffff"),
  club("mbeya", "Mbeya City", "MBEYA", "#12704a", "#ffffff"),
  club("geita", "Geita Gold", "GEITA", "#d4a017", "#0b1530"),
  club("kagera", "Kagera Sugar", "KAGERA", "#1aa34a", "#ffe14d"),
  club("polisi", "Polisi Tanzania", "POLISI", "#123a7a", "#9ad0ff"),
];
// Every side a fan can play for: clubs (Ligi Kuu, all season) and nations (campaigns such as Road to AFCON)
export const SIDES = [...CLUBS, ...NATIONS];
export const NATION_CODES = NATIONS.map((n) => n.code);
export const CLUB_CODES = CLUBS.map((n) => n.code);
export const SIDE_CODES = SIDES.map((n) => n.code);
export const nationBy = (code) => SIDES.find((n) => n.code === code) || null;   // any side: club or nation
export const kindOf = (code) => (CLUB_CODES.includes(code) ? "club" : NATION_CODES.includes(code) ? "nation" : null);
export const sameKind = (code) => (kindOf(code) === "club" ? CLUB_CODES : NATION_CODES);
