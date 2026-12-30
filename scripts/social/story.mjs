// Story video maker: Mashabiki motion graphics over captured game footage, in the style of the
// landing-page intro (word slams, flag-stripe wipe, lower thirds, score card, end card, white flashes).
//
//   node scripts/social/story.mjs <spec.json> <out.mp4> [--frames dir] [--still t]
//
// spec.json (times in seconds; see scripts/social/stories/*.json for working examples):
// { "seconds": 12, "footage": "<dir of f0000.jpg…>" (optional; no footage = night-navy ground),
//   "size": [1080, 1920],                         (optional; 1080x1080 for a square post)
//   "stripes": ["#e4232b","#ffffff","#0f1a14"],   (colours for the stripe wipe: club or flag colours)
//   "scenes": [
//     {"type": "words",  "from": 0.2, "to": 2.6, "words": ["Full", "match.", "Your", "club."], "yellow": [1, 3]},
//     {"type": "stripes","from": 2.6, "to": 5,   "words": ["Ligi", "Kuu"], "yellow": [1]},
//     {"type": "lower",  "from": 5,   "to": 7,   "label": "Pass", "text": "to the open player"},
//     {"type": "versus", "from": 7,   "to": 10,  "kicker": "Match Day", "home": {"code": "simba", "name": "Simba", "score": 3},
//                                               "away": {"code": "yanga", "name": "Yanga", "score": 2}, "sub": "4-a-side · 3 minutes"},
//     {"type": "chips",  "from": 7,   "to": 10,  "kicker": "Play to win", "title": ["Top the", "table"], "items": [["#1", "Fan of the week"], ["FC", "Fan Credit"]]},
//     {"type": "end",    "from": 10,  "title": ["Match", "Day"], "tag": "4-a-side · your club", "cta": "Play free", "url": "mashabiki.app"}
//   ] }
// Flashes fire on every scene start. The footage punches in on word hits and blurs behind cards.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { flagSvg } from "../../games/stadium-rush/src/flags.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const args = process.argv.slice(2);
const specPath = args[0], outPath = args[1];
if (!specPath || !outPath) { console.error("usage: node scripts/social/story.mjs <spec.json> <out.mp4> [--still t]"); process.exit(1); }
const opt = (k) => { const i = args.indexOf(k); return i > 0 ? args[i + 1] : null; };
const spec = JSON.parse(fs.readFileSync(specPath, "utf8"));
const [W, H] = spec.size || [1080, 1920];
const FPS = 30, total = Math.round(spec.seconds * FPS);
const S = W / 1080;                                   // scale for square or other sizes (layouts are drawn at 1080 wide)
const footage = spec.footage ? path.resolve(path.dirname(specPath), spec.footage) : null;
const frames = footage && fs.existsSync(footage) ? fs.readdirSync(footage).filter((f) => /^f\d+\.jpg$/.test(f)).sort() : [];

// Brand: emblem from the site, fonts from the brand kit
const idx = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const a = idx.indexOf('<svg width="0" height="0" style="position:absolute" aria-hidden="true">');
const defs = idx.slice(a, idx.indexOf("</svg>", a) + 6);
const font = (f) => "file://" + path.join(ROOT, "brand-kit/fonts", f);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const words = (ws, yellow = [], size) => ws.map((w, i) => `<span class="word${yellow.includes(i) ? " y" : ""}"${size ? ` style="font-size:${size}px"` : ""}>${esc(w)}</span>`).join("");
const flag = (c) => flagSvg(c, { w: 220, h: 147, cls: "fl" });

const layers = spec.scenes.map((s, i) => {
  const id = "S" + i;
  if (s.type === "words") return `<div class="layer" id="${id}"><div class="big">${words(s.words, s.yellow, s.size)}</div></div>`;
  if (s.type === "stripes") return `<div class="layer" id="${id}"><div class="stripes">${(spec.stripes || ["#006b45", "#ffd400", "#0f1a14", "#19c25a"]).map((c) => `<i style="background:${c}"></i>`).join("")}</div><div class="big" style="position:relative">${words(s.words, s.yellow, s.size)}</div></div>`;
  if (s.type === "lower") return `<div class="lower" id="${id}"><b>${esc(s.label)}</b><span>${esc(s.text || "")}</span></div>`;
  if (s.type === "versus") return `<div class="layer" id="${id}"><div class="card"><div class="kick">${esc(s.kicker || "")}</div>
    <div class="vs"><div class="t">${flag(s.home.code)}<b>${esc(s.home.name)}</b><em data-to="${s.home.score ?? 0}">0</em></div><div class="x">VS</div>
    <div class="t">${flag(s.away.code)}<b>${esc(s.away.name)}</b><em data-to="${s.away.score ?? 0}">0</em></div></div><div class="sub">${esc(s.sub || "")}</div></div></div>`;
  if (s.type === "chips") return `<div class="layer" id="${id}"><div class="card"><div class="kick">${esc(s.kicker || "")}</div>
    <div class="big ttl">${esc(s.title[0])}<br><span class="yl">${esc(s.title[1] || "")}</span></div>
    <div class="chips">${s.items.map(([k, t]) => `<div class="chip"><i>${esc(k)}</i>${esc(t)}</div>`).join("")}</div>${s.fine ? `<div class="fine">${esc(s.fine)}</div>` : ""}</div></div>`;
  if (s.type === "end") return `<div class="layer" id="${id}"><div class="end"><svg class="em" viewBox="0 0 200 300"><use href="#emblem"/></svg>
    <div class="logo">${esc(s.title[0])}<span>${esc(s.title[1] || "")}</span></div><div class="tag">${esc(s.tag || "")}</div>
    ${s.cta ? `<div class="btn">${esc(s.cta)}</div>` : ""}<div class="url">${esc(s.url || "mashabiki.app")}</div></div></div>`;
  throw new Error("unknown scene type " + s.type);
}).join("\n");

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:Unbounded;src:url(${font("Unbounded-wght-800.ttf")});font-weight:800 900}
@font-face{font-family:Unbounded;src:url(${font("Unbounded-wght-500.ttf")});font-weight:500}
@font-face{font-family:Inter;src:url(${font("Inter-wght-400.ttf")});font-weight:400 600}
@font-face{font-family:Inter;src:url(${font("Inter-wght-700.ttf")});font-weight:700 900}
*{box-sizing:border-box;margin:0}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:#0b1530;font-family:Inter,sans-serif;color:#fff}
#stage{position:absolute;left:0;top:0;width:1080px;height:${H / S}px;transform:scale(${S});transform-origin:0 0}
#bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform-origin:50% 45%}
#shade{position:absolute;inset:0;background:#0b1530}
.vig{position:absolute;inset:0;background:radial-gradient(120% 80% at 50% 45%,transparent 55%,rgba(0,0,0,.55))}
.layer{position:absolute;inset:0;display:grid;place-items:center;opacity:0}
.big{font-family:Unbounded;font-weight:800;text-transform:uppercase;letter-spacing:-.01em;line-height:.95;text-align:center}
.word{display:block;font-size:138px;color:#fff;text-shadow:0 8px 0 #006b45,0 14px 40px rgba(0,0,0,.6)}
.word.y,.yl{color:#ffd400}.word.y{text-shadow:0 8px 0 #7a5c00,0 14px 40px rgba(0,0,0,.6)}
.stripes{position:absolute;left:-10%;right:-10%;top:${H / S / 2 - 280}px;height:560px;transform:rotate(-8deg);display:grid}
.stripes i{display:block;transform-origin:left}
.lower{position:absolute;left:60px;right:60px;bottom:${H / S > 1400 ? 330 : 120}px;display:flex;align-items:center;gap:24px;opacity:0}
.lower b{font-family:Unbounded;font-weight:800;font-size:58px;line-height:1;text-transform:uppercase;background:#ffd400;color:#0f1a14;padding:18px 26px 14px;border-radius:14px;box-shadow:0 10px 0 #9b7414}
.lower span{font-weight:800;font-size:34px;text-shadow:0 2px 10px rgba(0,0,0,.7)}
.card{width:900px;padding:56px 50px;border-radius:44px;background:rgba(11,21,48,.86);border:3px solid rgba(255,212,0,.6);box-shadow:0 40px 90px rgba(0,0,0,.6);text-align:center}
.kick{font-weight:800;font-size:32px;letter-spacing:.2em;color:#ffd400;text-transform:uppercase}
.vs{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:20px;margin:40px 0 24px}
.vs .t{display:grid;justify-items:center;gap:18px}
.vs .t b{font-family:Unbounded;font-weight:800;font-size:44px;text-transform:uppercase}
.vs .t em{font-style:normal;font-family:Unbounded;font-weight:800;font-size:110px;color:#ffd400;line-height:1}
.vs .x{font-family:Unbounded;font-weight:800;font-size:60px;color:rgba(255,255,255,.6)}
.fl{width:220px;height:147px;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.5)}
.sub{font-weight:700;font-size:32px;color:rgba(255,255,255,.85)}
.ttl{font-size:76px;margin-top:20px}
.chips{display:grid;gap:24px;margin-top:40px;text-align:left}
.chip{display:flex;align-items:center;gap:26px;background:#f5f1e8;color:#0f1a14;border-radius:26px;padding:24px 30px;font-weight:800;font-size:40px;box-shadow:0 12px 0 rgba(0,0,0,.35)}
.chip i{flex:none;width:78px;height:78px;border-radius:20px;background:#006b45;display:grid;place-items:center;font-style:normal;font-size:32px;color:#ffd400;font-family:Unbounded;font-weight:800}
.fine{margin-top:34px;font-size:28px;font-weight:600;color:rgba(255,255,255,.7)}
.end{display:grid;justify-items:center;gap:24px;text-align:center}
.end svg.em{width:200px;height:300px;filter:drop-shadow(0 20px 40px rgba(0,0,0,.6))}
.end .logo{font-family:Unbounded;font-weight:800;font-size:128px;line-height:.9;text-transform:uppercase;text-shadow:0 10px 0 #006b45,0 20px 50px rgba(0,0,0,.6)}
.end .logo span{color:#ffd400;display:block}
.end .tag{font-weight:800;font-size:32px;letter-spacing:.14em;text-transform:uppercase;color:#ffd400}
.btn{margin-top:16px;font-family:Unbounded;font-weight:800;font-size:56px;text-transform:uppercase;background:#ffd400;color:#0f1a14;padding:28px 66px 24px;border-radius:30px;box-shadow:0 14px 0 #9b7414}
.url{font-weight:700;font-size:34px;color:rgba(255,255,255,.85)}
.flash{position:absolute;inset:0;background:#fff;opacity:0}
.bar{position:absolute;left:0;right:0;top:0;height:14px;display:flex}.bar i{flex:1}
</style></head><body>${defs}<div id="stage">
<img id="bg" src="" alt=""><div id="shade"></div><div class="vig"></div>
<div class="bar">${["#006b45", "#19c25a", "#ffd400", "#e4232b", "#12c6ef"].map((c) => `<i style="background:${c}"></i>`).join("")}</div>
${layers}
<div class="flash" id="flash"></div></div>
<script>
const SPEC=${JSON.stringify(spec.scenes)};
const $=s=>document.getElementById(s);
const cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const ease=x=>1-Math.pow(1-cl(x),3);
const back=x=>{x=cl(x);const c=1.9;return 1+(c+1)*Math.pow(x-1,3)+c*Math.pow(x-1,2)};
const env=(t,a,b,fi=.25,fo=.3)=>cl((t-a)/fi)*cl((b-t)/fo);
window.render=(t)=>{
  let punch=0, cardT=0, endT=0;
  SPEC.forEach((s,i)=>{
    const L=$('S'+i), a=s.from, b=s.to ?? 1e9;
    if(s.type==='words'||s.type==='stripes'){
      const e=env(t,a,b,.1,.3); L.style.opacity=e>0?1:0;
      punch+=Math.max(0,1-Math.abs(t-a-.05)/.25)*.05;
      const st=s.type==='stripes'?.25:0;
      if(s.type==='stripes') [...L.querySelectorAll('.stripes i')].forEach((x,k)=>{x.style.transform='scaleX('+ease((t-a-k*.08)/.35)*cl((b-t)/.35)+')'});
      [...L.querySelectorAll('.word')].forEach((w,k)=>{const q=back((t-a-st-k*.15)/.32);w.style.opacity=cl((t-a-st-k*.15)/.12)*cl((b-t)/.3);w.style.transform='scale('+(2.2-1.2*q)+')'});
    } else if(s.type==='lower'){
      L.style.opacity=env(t,a,b,.25,.3); L.style.transform='translateX('+((1-ease((t-a)/.35))*-700)+'px)';
    } else if(s.type==='versus'||s.type==='chips'){
      const e=env(t,a,b,.3,.3); L.style.opacity=e; L.style.transform='scale('+(0.9+0.1*back((t-a)/.45))+')'; cardT=Math.max(cardT,e);
      L.querySelectorAll('em[data-to]').forEach(m=>{m.textContent=Math.round(+m.dataset.to*ease((t-a-.5)/1.4))});
      [...L.querySelectorAll('.chip')].forEach((c,k)=>{const q=back((t-a-.4-k*.3)/.4);c.style.opacity=cl((t-a-.4-k*.3)/.15);c.style.transform='translateX('+((1-q)*500)+'px)'});
    } else if(s.type==='end'){
      const e=cl((t-a)/.4); L.style.opacity=e; L.style.transform='scale('+(0.85+0.15*back((t-a)/.5))+')'; endT=e;
      const bt=L.querySelector('.btn'); if(bt) bt.style.transform='scale('+(1+.05*Math.max(0,Math.sin((t-a-.9)*6)))+')';
    }
  });
  const drift=1.04+.02*Math.sin(t*.4);
  $('bg').style.transform='scale('+(drift+punch+cardT*.06)+')';
  $('bg').style.filter='blur('+(Math.max(cardT,endT)*14)+'px) saturate('+(1.1-cardT*.2)+')';
  $('shade').style.opacity=Math.min(.92,.3+cardT*.45+endT*.35+(t<.35?(1-t/.35)*.62:0));
  $('flash').style.opacity=SPEC.reduce((p,s)=>Math.max(p,(1-Math.abs(t-s.from)/.12)*.5),0);
};
</script></body></html>`;

const work = fs.mkdtempSync(path.join(os.tmpdir(), "story-"));
fs.writeFileSync(path.join(work, "compose.html"), html);
const outFrames = opt("--frames") || path.join(work, "out");
fs.mkdirSync(outFrames, { recursive: true });
const still = opt("--still");

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: W, height: H } });
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await p.goto("file://" + path.join(work, "compose.html"));
await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(500);
const list = still != null ? [Math.round(+still * FPS)] : [...Array(total).keys()];
for (const f of list) {
  const src = frames.length ? "file://" + path.join(footage, frames[Math.min(f, frames.length - 1)]) : "";
  await p.evaluate(async ({ src, t }) => { const im = document.getElementById("bg"); if (src && !im.src.endsWith(src)) { im.src = src; await im.decode(); } if (!src) im.style.display = "none"; render(t); }, { src, t: f / FPS });
  await p.screenshot({ path: still != null ? outPath : path.join(outFrames, `c${String(f).padStart(4, "0")}.jpg`), type: still != null && /\.png$/.test(outPath) ? "png" : "jpeg", ...(still != null && /\.png$/.test(outPath) ? {} : { quality: 94 }) });
}
await b.close();
if (errs.length) console.error("page errors", errs);
if (still == null) {
  execFileSync("ffmpeg", ["-v", "error", "-y", "-framerate", String(FPS), "-i", path.join(outFrames, "c%04d.jpg"), "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", outPath]);
  console.log("wrote", outPath, total, "frames");
} else console.log("wrote still", outPath);
