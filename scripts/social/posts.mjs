// Still post maker: draws the design system's story, feed and result templates as full-size JPGs.
//
//   node scripts/social/posts.mjs scripts/social/posts/batch-1.json social/batch-1
//
// Each post: { "file", "layout": "story" | "feed" | "result", "kicker", ... } (see posts/batch-1.json).
// Text safe areas: story 60px sides and 250px top/bottom; feed and square 60px.
// "crop": { "x", "y", "zoom" } moves the still: x and y are percentages, zoom 1 = just covers.
// "lift" (story) slides the still up by that many pixels, so the title doesn't cover the player and ball.
// "stillHeight" (feed) is the still's share of the post in percent, 62 by default. "line" is optional in story and feed.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { flagSvg } from "../../games/stadium-rush/src/flags.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const [specPath, outDir] = process.argv.slice(2);
if (!specPath || !outDir) { console.error("usage: node scripts/social/posts.mjs <posts.json> <out dir>"); process.exit(1); }
const posts = JSON.parse(fs.readFileSync(specPath, "utf8"));

const MIME = { ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".ttf": "font/ttf" };
const data = (p) => `data:${MIME[path.extname(p)]};base64,${fs.readFileSync(path.join(ROOT, "brand-kit", p)).toString("base64")}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const font = (family, weight, file) => `@font-face{font-family:${family};font-weight:${weight};src:url(${data(`fonts/${file}`)})}`;

const CSS = `${font("Unbounded", 800, "Unbounded-wght-800.ttf")}${font("Inter", 700, "Inter-wght-700.ttf")}
:root{--pitch:#006b45;--mint:#19c25a;--yellow:#ffd400;--yellow-deep:#9b7414;--red:#e4232b;--cyan:#12c6ef;--navy:#0b1530;--ink:#0f1a14}
*{box-sizing:border-box;margin:0}body{position:relative;overflow:hidden;background:var(--navy);color:#fff;font:700 32px/1.3 Inter}
.bar{position:absolute;inset:0 0 auto;height:14px;display:flex}.bar i{flex:1}
.still{position:absolute;inset:0 0 auto;overflow:hidden}.still img{width:100%;height:100%;object-fit:cover}
.shade{position:absolute;inset:0}
.disp{font-family:Unbounded;font-weight:800;text-transform:uppercase;line-height:.95;white-space:nowrap}
.slam{text-shadow:0 8px 0 var(--pitch),0 14px 40px rgba(0,0,0,.6)}
.y{color:var(--yellow)}.slam .y{text-shadow:0 8px 0 #7a5c00,0 14px 40px rgba(0,0,0,.6)}
.kick{letter-spacing:.2em;color:var(--yellow);text-transform:uppercase}
.btn{font:800 44px/1 Unbounded;text-transform:uppercase;white-space:nowrap;background:var(--yellow);color:var(--ink);border-radius:30px;box-shadow:0 14px 0 var(--yellow-deep);padding:30px 50px 26px}
.row{display:flex;align-items:center;gap:30px}
.card{position:absolute;left:60px;right:60px;top:210px;padding:60px 36px;text-align:center;background:rgba(11,21,48,.86);border:3px solid rgba(255,212,0,.6);border-radius:44px;box-shadow:0 40px 90px rgba(0,0,0,.6)}
.vs{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:16px;margin:50px 0 40px}
.side{display:grid;justify-items:center;gap:24px}.side svg{border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.45)}`;

const BAR = `<div class="bar">${["pitch", "mint", "yellow", "red", "cyan"].map((c) => `<i style="background:var(--${c})"></i>`).join("")}</div>`;
const still = (p, h, lift = 0) => {
  const { x = 50, y = 50, zoom = 1 } = p.crop || {};
  return `<div class="still" style="height:${h};top:${-lift}px"><img src="${data(p.still)}" style="object-position:${x}% ${y}%;transform:scale(${zoom});transform-origin:${x}% ${y}%"></div>`;
};
const title = (p, size) => `<div class="disp slam" style="font-size:${size}px">${esc(p.title[0])}<br><span class="y">${esc(p.title[1])}</span></div>`;
const side = (s) => `<div class="side">${flagSvg(s.code, { w: 230, h: 154 })}<b class="disp" style="font-size:52px">${esc(s.name)}</b><b class="disp y" style="font-size:150px">${esc(s.score)}</b></div>`;

const LAYOUTS = {
  story: { size: [1080, 1920], html: (p) => `${still(p, "100%", p.lift)}
    <div class="shade" style="background:linear-gradient(180deg,rgba(11,21,48,.6) 0%,rgba(11,21,48,.1) 32%,rgba(11,21,48,.1) 48%,var(--navy) ${((1910 - (p.lift || 0)) / 1920) * 100}%)"></div>${BAR}
    <img src="${data("logo-svg/mashabiki-logo-horizontal-white.svg")}" style="position:absolute;left:60px;top:250px;width:400px" data-safe>
    <div style="position:absolute;left:60px;bottom:264px" data-safe><div class="kick">${esc(p.kicker)}</div>
      <div style="margin:22px 0 30px">${title(p, p.titleSize || 150)}</div>${p.line ? `<div style="font-size:42px;margin-bottom:44px">${esc(p.line)}</div>` : ""}
      <div class="row"><span class="btn">${esc(p.cta)}</span><span style="font-size:36px">mashabiki.app</span></div></div>` },
  feed: { size: [1080, 1350], html: (p) => `${still(p, `${p.stillHeight || 62}%`)}
    <div class="shade" style="height:${(p.stillHeight || 62) + 0.2}%;background:linear-gradient(180deg,rgba(11,21,48,0) 68%,var(--navy) 100%)"></div>${BAR}
    <div style="position:absolute;left:60px;right:60px;bottom:74px" data-safe><div class="kick" style="font-size:30px">${esc(p.kicker)}</div>
      <div style="margin:20px 0 24px">${title(p, p.titleSize || 110)}</div>${p.line ? `<div style="font-size:36px;margin-bottom:36px">${esc(p.line)}</div>` : ""}
      <div class="row"><span class="btn" style="font-size:38px">${esc(p.cta)}</span><span>mashabiki.app</span><img src="${data("logo-svg/mashabiki-emblem.svg")}" style="height:120px;margin-left:auto"></div></div>` },
  result: { size: [1080, 1080], html: (p) => `<div class="shade" style="background:radial-gradient(120% 90% at 50% 0%,var(--pitch) 0%,var(--navy) 70%)"></div>${BAR}
    <img src="${data("logo-svg/mashabiki-logo-horizontal-white.svg")}" style="position:absolute;left:360px;top:76px;width:360px" data-safe>
    <div class="card" data-safe><div class="kick" style="font-size:30px">${esc(p.kicker)}</div>
      <div class="vs">${side(p.home)}<b class="disp" style="font-size:60px;color:rgba(255,255,255,.6)">VS</b>${side(p.away)}</div><div>${esc(p.line)}</div></div>
    <div style="position:absolute;left:60px;right:60px;bottom:70px;text-align:center;font-size:36px" data-safe>${esc(p.cta)} <b class="y">mashabiki.app</b></div>` },
};

fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
try {
  for (const p of posts) {
    const { size: [width, height], html } = LAYOUTS[p.layout];
    const page = await browser.newPage({ viewport: { width, height } });
    await page.setContent(`<!doctype html><meta charset="utf-8"><style>${CSS}body{height:${height}px}</style>${html(p)}`);
    await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
    // Fail rather than ship clipped or overlapping text
    const bad = await page.evaluate(([w, h, top]) => {
      const blocks = [...document.querySelectorAll("[data-safe]")], out = [];
      const rects = blocks.map((b) => b.getBoundingClientRect());
      for (const b of blocks) for (const e of [b, ...b.querySelectorAll("*")]) {
        const r = e.getBoundingClientRect();
        if (r.left < 59 || r.right > w - 59 || r.top < top || r.bottom > h - top) out.push(`outside the safe area: ${(e.textContent || e.tagName).trim().slice(0, 40)}`);
      }
      rects.forEach((a, i) => rects.slice(i + 1).forEach((b) => { if (a.top < b.bottom && b.top < a.bottom && a.left < b.right && b.left < a.right) out.push("blocks overlap"); }));
      return [...new Set(out)];
    }, [width, height, p.layout === "story" ? 250 : 60]);
    if (bad.length) throw new Error(`${p.file}: ${bad.join("; ")}`);
    await page.screenshot({ path: path.join(outDir, p.file), type: "jpeg", quality: 92 });
    await page.close();
    console.log(`${p.file} ${width}x${height}`);
  }
} finally { await browser.close(); }
