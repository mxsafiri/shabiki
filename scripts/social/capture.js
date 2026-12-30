// Capture game footage frame by frame on a virtual clock, for social videos and stills.
// The page's clock only moves when we say so, so every frame is sharp however slow the machine.
//
//   node scripts/social/capture.js <game> <frames> <outdir> [width height]
//   game: match | rush | penalty     width x height: output size (default 1080 1920, a story)
//
// match: plays the menu's demo match (computer v computer) with the menu hidden.
// rush:  plays a solo run with a simple pilot.   penalty: the shootout scene behind the menu.
// Needs the dev server: node scripts/dev.js (port 3000).
const { chromium } = require("playwright");
const fs = require("fs");
const [game = "match", N0 = "30", OUT = "frames", W0 = "1080", H0 = "1920"] = process.argv.slice(2);
const N = +N0, W = +W0, H = +H0;
fs.mkdirSync(OUT, { recursive: true });
const URL = { match: "/games/match/?promo=1", rush: "/games/stadium-rush/?promo=1", penalty: "/games/penalty/?promo=1" }[game];
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const p = await b.newPage({ viewport: { width: W / 2, height: H / 2 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.addInitScript(() => {
    localStorage.setItem("rush_tut", "1"); localStorage.setItem("rush_quality", "2"); localStorage.setItem("rush_haptics", "0"); localStorage.setItem("rush_muted", "1");
    let t = 0; const q = []; const d0 = Date.now();
    performance.now = () => t; Date.now = () => d0 + t;
    window.requestAnimationFrame = (cb) => { q.push(cb); return q.length; };
    window.cancelAnimationFrame = () => {};
    window.__adv = (ms) => { t += ms; const c = q.splice(0); for (const f of c) try { f(t); } catch (e) { console.error(e); } };
  });
  await p.goto("http://127.0.0.1:3000" + URL);
  for (let i = 0; i < 400; i++) { await p.evaluate(() => __adv(33)); if (await p.$("#boot.done")) break; await p.waitForTimeout(50); }
  if (game === "rush") {
    await p.evaluate(() => document.getElementById("btn-solo").click());
    for (let i = 0; i < 110; i++) await p.evaluate(() => __adv(33.333));       // countdown
  }
  // Clean frame: no menus, HUD or hints
  await p.addStyleTag({ content: ".screen, #menu, .boot, .hud, #hud, .sk-hint, .toast { display: none !important; }" });
  for (let i = 0; i < 45; i++) await p.evaluate(() => __adv(33.333));      // let play settle
  const plan = ["ArrowLeft", "Space", "ArrowRight", "ArrowDown", "ArrowRight", "KeyE", "ArrowLeft", "Space"];
  const t0 = Date.now();
  for (let f = 0; f < N; f++) {
    if (game === "rush" && f % 26 === 13) await p.keyboard.press(plan[(f / 26 | 0) % plan.length]);
    await p.evaluate(() => __adv(1000 / 30));
    await p.screenshot({ path: `${OUT}/f${String(f).padStart(4, "0")}.jpg`, type: "jpeg", quality: 92 });
    if (f % 30 === 0) console.log("frame", f, ((Date.now() - t0) / (f + 1) / 1000).toFixed(2) + "s/frame");
  }
  console.log("errors", JSON.stringify(errs.slice(0, 5)));
  await b.close();
})();
