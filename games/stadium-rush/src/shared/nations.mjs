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
export const NATION_CODES = NATIONS.map((n) => n.code);
export const nationBy = (code) => NATIONS.find((n) => n.code === code) || null;
