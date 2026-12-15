// Flags drawn as small SVGs from the catalogue description (no image files, no emoji fonts).
import { nationBy } from "./shared/nations.mjs";

const star = (cx, cy, r, fill) => {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.42 : r;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`);
  }
  return `<polygon points="${pts.join(" ")}" fill="${fill}"/>`;
};

export function flagSvg(code, { w = 60, h = 40, cls = "flag" } = {}) {
  const n = nationBy(code); if (!n) return "";
  const f = n.flag, W = 60, H = 40;
  let body = "";
  if (f.type === "h") {
    const ws = f.weights || f.colors.map(() => 1), tot = ws.reduce((a, b) => a + b, 0);
    let y = 0; f.colors.forEach((c, i) => { const hh = (H * ws[i]) / tot; body += `<rect x="0" y="${y.toFixed(2)}" width="${W}" height="${(hh + 0.3).toFixed(2)}" fill="${c}"/>`; y += hh; });
  } else if (f.type === "v") {
    f.colors.forEach((c, i) => { body += `<rect x="${(i * W) / f.colors.length}" y="0" width="${W / f.colors.length + 0.3}" height="${H}" fill="${c}"/>`; });
  } else if (f.type === "solid") {
    body = `<rect width="${W}" height="${H}" fill="${f.colors[0]}"/>`;
  } else if (f.type === "diag") {
    // Tanzania: green top-left, blue bottom-right, black band edged in gold
    body = `<rect width="${W}" height="${H}" fill="#00a3dd"/><polygon points="0,0 ${W},0 0,${H}" fill="#1eb53a"/>
      <polygon points="0,${H} 0,${H - 12} ${W - 18},0 ${W},0 ${W},12 18,${H}" fill="#fcd116"/>
      <polygon points="0,${H} 0,${H - 7} ${W - 11},0 ${W},0 ${W},7 11,${H}" fill="#000"/>`;
  } else if (f.type === "za") {
    body = `<rect width="${W}" height="${H / 2}" fill="#e03c31"/><rect y="${H / 2}" width="${W}" height="${H / 2}" fill="#001489"/>
      <polygon points="0,0 22,20 0,40" fill="#fff"/><path d="M0 -2 L26 20 L0 42 M26 20 H62" stroke="#fff" stroke-width="13" fill="none"/>
      <path d="M0 -2 L26 20 L0 42 M26 20 H62" stroke="#007749" stroke-width="8" fill="none"/>
      <polygon points="0,5 18,20 0,35" fill="#ffb81c"/><polygon points="0,9 13,20 0,31" fill="#000"/>`;
  }
  const e = f.emblem;
  if (e === "star") body += star(30, 20, 7, "#000");
  if (e === "star-green") body += star(30, 20, 6, "#00853f");
  if (e === "star-yellow") body += star(30, 20, 5.5, "#fcd116");
  if (e === "gold-dot") body += `<circle cx="30" cy="20" r="4" fill="#c09300"/>`;
  if (e === "circle") body += `<circle cx="30" cy="20" r="7" fill="#fff"/><circle cx="30" cy="20" r="3.2" fill="#9c9c9c"/>`;
  if (e === "shield") body += `<ellipse cx="30" cy="20" rx="5" ry="10" fill="#bb0000" stroke="#000" stroke-width="1.5"/><rect x="29.3" y="11" width="1.4" height="18" fill="#fff"/>`;
  if (e === "pentagram") {
    const p = []; for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5; p.push(`${(30 + 8 * Math.cos(a)).toFixed(1)},${(21 + 8 * Math.sin(a)).toFixed(1)}`); }
    body += `<polygon points="${p.join(" ")}" fill="none" stroke="#006233" stroke-width="1.6"/>`;
  }
  return `<svg class="${cls}" viewBox="0 0 ${W} ${H}" width="${w}" height="${h}" role="img" aria-label="Flag of ${n.name}">${body}</svg>`;
}
