// Stadium Rush country catalogue. Kits are original designs in each flag's colours, not official kits.
// To add a country: add a row here and the same code to game_nations in db/schema.sql (the server checks both).
export const NATIONS = [
  { code: "tz", name: "Tanzania",     short: "TAN", kit: { shirt: "#1eb53a", trim: "#fcd116", shorts: "#00a3dd", socks: "#1eb53a" } },
  { code: "ke", name: "Kenya",        short: "KEN", kit: { shirt: "#c8102e", trim: "#ffffff", shorts: "#111111", socks: "#006600" } },
  { code: "ug", name: "Uganda",       short: "UGA", kit: { shirt: "#fcdc04", trim: "#d90000", shorts: "#111111", socks: "#fcdc04" } },
  { code: "ng", name: "Nigeria",      short: "NGA", kit: { shirt: "#008751", trim: "#ffffff", shorts: "#ffffff", socks: "#008751" } },
  { code: "gh", name: "Ghana",        short: "GHA", kit: { shirt: "#ffffff", trim: "#ce1126", shorts: "#ffffff", socks: "#fcd116" } },
  { code: "za", name: "South Africa", short: "RSA", kit: { shirt: "#ffb612", trim: "#007a4d", shorts: "#007a4d", socks: "#ffb612" } },
  { code: "ma", name: "Morocco",      short: "MAR", kit: { shirt: "#c1272d", trim: "#006233", shorts: "#006233", socks: "#c1272d" } },
  { code: "sn", name: "Senegal",      short: "SEN", kit: { shirt: "#ffffff", trim: "#00853f", shorts: "#ffffff", socks: "#fdef42" } },
  { code: "eg", name: "Egypt",        short: "EGY", kit: { shirt: "#ce1126", trim: "#ffffff", shorts: "#ffffff", socks: "#111111" } },
  { code: "cm", name: "Cameroon",     short: "CMR", kit: { shirt: "#007a5e", trim: "#fcd116", shorts: "#ce1126", socks: "#fcd116" } },
];
export const NATION = Object.fromEntries(NATIONS.map(n => [n.code, n]));
export const isNation = (c) => Object.prototype.hasOwnProperty.call(NATION, c);
