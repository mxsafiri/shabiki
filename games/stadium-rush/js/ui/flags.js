// Simplified flag drawings (SVG, 3:2) so they look the same on every device. Emoji flags don't show on Windows.
const star = (cx, cy, r, fill, stroke = "") => {
  const p = [];
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.4 : r; p.push(`${(cx + Math.cos(a) * rr).toFixed(2)},${(cy + Math.sin(a) * rr).toFixed(2)}`); }
  return `<polygon points="${p.join(" ")}" fill="${stroke ? "none" : fill}" ${stroke ? `stroke="${stroke}" stroke-width="1.6"` : ""}/>`;
};
const hs = (cols) => cols.map((c, i) => `<rect y="${(i * 20) / cols.length}" width="30" height="${20 / cols.length + 0.05}" fill="${c}"/>`).join("");
const vs = (cols) => cols.map((c, i) => `<rect x="${(i * 30) / cols.length}" width="${30 / cols.length + 0.05}" height="20" fill="${c}"/>`).join("");
const FLAGS = {
  tz: `<rect width="30" height="20" fill="#00a3dd"/><polygon points="0,0 30,0 0,20" fill="#1eb53a"/><polygon points="0,20 0,15 22.5,0 30,0 30,5 7.5,20" fill="#fcd116"/><polygon points="0,20 0,17.5 26.2,0 30,0 30,2.5 3.8,20" fill="#000"/>`,
  ke: `${hs(["#000", "#fff", "#bb0000", "#fff", "#006600"].map((c, i) => c))}<rect y="0" width="30" height="6" fill="#000"/><rect y="6" width="30" height="1.2" fill="#fff"/><rect y="7.2" width="30" height="5.6" fill="#bb0000"/><rect y="12.8" width="30" height="1.2" fill="#fff"/><rect y="14" width="30" height="6" fill="#006600"/><ellipse cx="15" cy="10" rx="2.6" ry="5.4" fill="#bb0000" stroke="#000" stroke-width="0.6"/><ellipse cx="15" cy="10" rx="0.9" ry="4" fill="#000"/>`,
  ug: `${hs(["#000", "#fcdc04", "#d90000", "#000", "#fcdc04", "#d90000"])}<circle cx="15" cy="10" r="4" fill="#fff"/><circle cx="15" cy="10" r="1.6" fill="#888"/>`,
  ng: vs(["#008751", "#fff", "#008751"]),
  gh: `${hs(["#ce1126", "#fcd116", "#006b3f"])}${star(15, 10.4, 3.2, "#000")}`,
  za: `<rect width="30" height="10" fill="#e03c31"/><rect y="10" width="30" height="10" fill="#001489"/><polygon points="0,0 4,0 14,7.5 30,7.5 30,12.5 14,12.5 4,20 0,20" fill="#fff"/><polygon points="0,0 2.4,0 13,8.3 30,8.3 30,11.7 13,11.7 2.4,20 0,20" fill="#007749"/><polygon points="0,2.5 9.5,10 0,17.5" fill="#ffb81c"/><polygon points="0,4 7.6,10 0,16" fill="#000"/>`,
  ma: `<rect width="30" height="20" fill="#c1272d"/>${star(15, 10.5, 5, "", "#006233")}`,
  sn: `${vs(["#00853f", "#fdef42", "#e31b23"])}${star(15, 10.4, 3, "#00853f")}`,
  eg: `${hs(["#ce1126", "#fff", "#000"])}<rect x="13.6" y="7.6" width="2.8" height="4.4" rx="1" fill="#c09300"/>`,
  cm: `${vs(["#007a5e", "#ce1126", "#fcd116"])}${star(15, 10.4, 3, "#fcd116")}`,
};
export function flagSvg(code, cls = "flag") {
  return `<svg class="${cls}" viewBox="0 0 30 20" aria-hidden="true" preserveAspectRatio="none">${FLAGS[code] || '<rect width="30" height="20" fill="#334"/>'}</svg>`;
}
