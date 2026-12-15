// Procedural canvas textures: pitch, ball, LED boards, decals, glows. No image files to download.
import * as THREE from "three";
import { flagSvg } from "../ui/flags.js";

function canvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; }
function tex(c, { repeat, aniso = 4, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
// Small deterministic noise for texture detail (looks only; not part of the game rules)
function grain(ctx, w, h, amount, seed = 7) {
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  let a = seed;
  for (let i = 0; i < d.length; i += 4) {
    a = (a * 1664525 + 1013904223) >>> 0;
    const n = ((a >>> 24) / 255 - 0.5) * amount;
    d[i] += n; d[i + 1] += n * 1.2; d[i + 2] += n * 0.6;
  }
  ctx.putImageData(img, 0, 0);
}

// Pitch tile: 40 m wide x 60 m long, mowing stripes every 6 m, touchlines and a centre-circle hint.
export function pitchTexture(maxAniso) {
  const W = 512, H = 768;
  const [c, x] = canvas(W, H);
  const pxm = H / 60;                       // pixels per metre along the run
  for (let i = 0; i < 10; i++) {
    x.fillStyle = i % 2 ? "#2f8f3a" : "#277f33";
    x.fillRect(0, i * 6 * pxm, W, 6 * pxm);
  }
  grain(x, W, H, 18);
  // subtle cross-mow
  x.globalAlpha = 0.06; x.fillStyle = "#000";
  for (let i = 0; i < 8; i++) if (i % 2) x.fillRect(i * W / 8, 0, W / 8, H);
  x.globalAlpha = 1;
  x.strokeStyle = "rgba(255,255,255,.85)"; x.lineWidth = 4;
  const mx = (m) => W / 2 + (m / 40) * W;   // metres across → pixels
  x.beginPath(); x.moveTo(mx(-18), 0); x.lineTo(mx(-18), H); x.moveTo(mx(18), 0); x.lineTo(mx(18), H); x.stroke();
  return tex(c, { aniso: maxAniso });
}
// Halfway line + centre circle decal (placed every so often)
export function centreTexture() {
  const [c, x] = canvas(512, 512);
  x.strokeStyle = "rgba(255,255,255,.85)"; x.lineWidth = 6;
  x.beginPath(); x.arc(256, 256, 200, 0, Math.PI * 2); x.stroke();
  x.beginPath(); x.moveTo(0, 256); x.lineTo(512, 256); x.stroke();
  x.fillStyle = "rgba(255,255,255,.9)"; x.beginPath(); x.arc(256, 256, 9, 0, Math.PI * 2); x.fill();
  return tex(c);
}
// Penalty box markings in front of a goal (18-yard box, 6-yard box, spot, arc)
export function boxTexture() {
  const [c, x] = canvas(512, 512);
  x.strokeStyle = "rgba(255,255,255,.85)"; x.lineWidth = 6;
  const m = 512 / 44;                         // canvas = 44 m wide, 44 m deep; goal line at the top
  x.strokeRect(256 - 20.16 * m, 0, 40.32 * m, 16.5 * m);
  x.strokeRect(256 - 9.16 * m, 0, 18.32 * m, 5.5 * m);
  x.beginPath(); x.arc(256, 11 * m, 9.15 * m, Math.PI * 0.2, Math.PI * 0.8); x.stroke();
  x.fillStyle = "rgba(255,255,255,.9)"; x.beginPath(); x.arc(256, 11 * m, 6, 0, Math.PI * 2); x.fill();
  x.beginPath(); x.moveTo(0, 2); x.lineTo(512, 2); x.stroke();
  return tex(c);
}

// Ball: white with dark pentagon-ish panels, mapped on a sphere
export function ballTexture() {
  const [c, x] = canvas(512, 256);
  x.fillStyle = "#f6f6f2"; x.fillRect(0, 0, 512, 256);
  x.fillStyle = "#16202b";
  const pent = (cx, cy, r, rot) => { x.beginPath(); for (let i = 0; i < 5; i++) { const a = rot + i * Math.PI * 2 / 5; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.9); } x.closePath(); x.fill(); };
  for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) {
    const cx = (i + (row % 2) * 0.5) * 512 / 6 + 20, cy = 40 + row * 88;
    pent(cx, cy, row === 1 ? 30 : 24, row * 0.6);
  }
  x.strokeStyle = "rgba(20,30,40,.35)"; x.lineWidth = 2;
  for (let i = 0; i < 12; i++) { x.beginPath(); x.moveTo(i * 43, 0); x.lineTo(i * 43 + 30, 256); x.stroke(); }
  x.fillStyle = "#ffd400"; x.fillRect(0, 124, 512, 8);   // Shabiki yellow band
  return tex(c);
}

// LED advertising board strip
export function ledTexture(lines, colors) {
  const W = 2048, H = 128;
  const [c, x] = canvas(W, H);
  x.fillStyle = "#06102a"; x.fillRect(0, 0, W, H);
  let px = 0, k = 0;
  x.textBaseline = "middle";
  while (px < W) {
    const text = lines[k % lines.length], col = colors[k % colors.length];
    x.font = "900 74px Unbounded, Archivo, Arial Black, sans-serif";
    const w = x.measureText(text).width + 120;
    x.fillStyle = col.bg; x.fillRect(px, 0, w, H);
    x.fillStyle = col.fg; x.fillText(text, px + 60, H / 2 + 4);
    px += w; k++;
  }
  // LED pixel grid
  x.fillStyle = "rgba(0,0,0,.28)";
  for (let i = 0; i < W; i += 6) x.fillRect(i, 0, 2, H);
  for (let j = 0; j < H; j += 6) x.fillRect(0, j, W, 2);
  const t = tex(c, { repeat: [1, 1] });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

// Shirt number decal
export function numberTexture(num, fg, outline) {
  const [c, x] = canvas(128, 128);
  x.font = "900 92px Unbounded, Archivo, Arial Black, sans-serif";
  x.textAlign = "center"; x.textBaseline = "middle";
  x.lineWidth = 8; x.strokeStyle = outline; x.strokeText(String(num), 64, 70);
  x.fillStyle = fg; x.fillText(String(num), 64, 70);
  return tex(c);
}

// Soft round glow (floodlights, power-ups, blob shadows)
export function glowTexture(inner = "rgba(255,255,255,1)", outer = "rgba(255,255,255,0)") {
  const [c, x] = canvas(128, 128);
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner); g.addColorStop(0.35, inner.replace(/[\d.]+\)$/, ".45)")); g.addColorStop(1, outer);
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return tex(c, { srgb: false });
}
export function shadowTexture() {
  const [c, x] = canvas(64, 64);
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(0,0,0,.55)"); g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return tex(c, { srgb: false });
}

// Token face: gold coin with a ball emblem
export function tokenTexture() {
  const [c, x] = canvas(128, 128);
  const g = x.createRadialGradient(50, 44, 6, 64, 64, 64);
  g.addColorStop(0, "#fff3b0"); g.addColorStop(0.5, "#ffc72c"); g.addColorStop(1, "#c98a00");
  x.fillStyle = g; x.beginPath(); x.arc(64, 64, 62, 0, Math.PI * 2); x.fill();
  x.strokeStyle = "#8a5a00"; x.lineWidth = 5; x.beginPath(); x.arc(64, 64, 50, 0, Math.PI * 2); x.stroke();
  x.fillStyle = "#3d2a00";
  x.font = "900 54px Unbounded, Arial Black, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
  x.fillText("S", 64, 68);
  return tex(c);
}
// Power-up icon on a transparent background
export function powerTexture(kind) {
  const [c, x] = canvas(128, 128);
  const col = { x2: "#ffd400", boost: "#2fd3ff", shield: "#7cff9b" }[kind];
  x.fillStyle = "rgba(6,16,42,.85)"; x.beginPath(); x.arc(64, 64, 56, 0, Math.PI * 2); x.fill();
  x.strokeStyle = col; x.lineWidth = 7; x.beginPath(); x.arc(64, 64, 52, 0, Math.PI * 2); x.stroke();
  x.fillStyle = col; x.strokeStyle = col;
  if (kind === "x2") { x.font = "900 52px Unbounded, Arial Black, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("x2", 64, 68); }
  if (kind === "boost") { x.lineWidth = 11; x.lineJoin = "round"; for (const dy of [-14, 14]) { x.beginPath(); x.moveTo(40, 52 + dy); x.lineTo(64, 34 + dy); x.lineTo(88, 52 + dy); x.stroke(); } }
  if (kind === "shield") { x.beginPath(); x.moveTo(64, 28); x.lineTo(94, 40); x.lineTo(90, 72); x.lineTo(64, 98); x.lineTo(38, 72); x.lineTo(34, 40); x.closePath(); x.fill(); }
  return tex(c);
}
// Stripes for cones / hurdles
export function stripeTexture(a, b, n = 6) {
  const [c, x] = canvas(64, 64);
  for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? b : a; x.fillRect(0, (i * 64) / n, 64, 64 / n + 1); }
  return tex(c);
}

// Nation flag as a texture, drawn from the same SVG the menus use
export function flagCanvas(code) {
  const [c, x] = canvas(240, 160);
  x.fillStyle = "#334"; x.fillRect(0, 0, 240, 160);
  const t = tex(c);
  const img = new Image();
  img.onload = () => { x.drawImage(img, 0, 0, 240, 160); t.needsUpdate = true; };
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(flagSvg(code).replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160" '));
  return t;
}
