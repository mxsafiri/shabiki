// Stadium Rush: app flow (menu → countdown → run → results), fixed-step loop, HUD and input wiring.
import { NATIONS, NATION, isNation } from "./sim/nations.js";
import { makeCourse, createRun, step, summary, comboMult, DT, MATCH_TICKS, HZ } from "./sim/sim.js";
import { createWorld, pickQuality } from "./render/world.js";
import { createInput } from "./input.js";
import { createAudio } from "./audio.js";
import { flagSvg } from "./ui/flags.js";

const $ = (s) => document.querySelector(s);
const show = (el, on = true) => { (typeof el === "string" ? $(el) : el).hidden = !on; };
const store = {
  get: (k, d) => { try { const v = localStorage.getItem("sr_" + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem("sr_" + k, JSON.stringify(v)); } catch {} },
};

// ---------- State ----------
const app = {
  mode: "menu",            // menu | countdown | play | paused | results
  nation: store.get("nation", "tz"),
  me: null,
  run: null, prev: { z: 0, x: 0, y: 0 }, queue: "", log: [], seed: 0,
  acc: 0, last: performance.now(), countT: 0, hintUntil: 0, hintsShown: new Set(),
};
if (!isNation(app.nation)) app.nation = "tz";
const rivalOf = (code) => { const i = NATIONS.findIndex(n => n.code === code); return NATIONS[(i + 1) % NATIONS.length]; };

// ---------- World ----------
const canvas = $("#stage");
let world;
try {
  world = createWorld(canvas, { home: NATION[app.nation], away: rivalOf(app.nation), quality: pickQuality() });
} catch (e) {
  console.error(e);
  $("#loading").innerHTML = '<div class="panel small"><h2>3D isn\'t available</h2><p class="fine">Stadium Rush needs WebGL. Try another browser or turn on hardware acceleration.</p><a class="btn btn-gold" href="/#play">Back to Shabiki</a></div>';
  throw e;
}
const audio = createAudio();
addEventListener("resize", () => world.resize());

// ---------- Menu ----------
function renderNations() {
  $("#nations").innerHTML = NATIONS.map(n => `<button class="nation" role="radio" aria-checked="${n.code === app.nation}" data-code="${n.code}">${flagSvg(n.code)}<span>${n.name}</span></button>`).join("");
}
renderNations();
$("#nations").addEventListener("click", (e) => {
  const b = e.target.closest(".nation"); if (!b) return;
  setNation(b.dataset.code, true);
});
function setNation(code, save) {
  app.nation = code; store.set("nation", code); renderNations();
  rebuildWorld();
  if (save && app.me?.signedIn) { /* saved to the profile once the game API is live */ }
}
function rebuildWorld() {
  // Kits and crowd colours depend on the two nations: rebuild the scene (cheap, done on the menu only)
  world.renderer.dispose();
  world = createWorld(canvas, { home: NATION[app.nation], away: rivalOf(app.nation), quality: pickQuality() });
}
$("#pb").textContent = store.get("pb", 0).toLocaleString();
$("#mute-btn").textContent = audio.muted ? "Sound off" : "Sound on";
$("#mute-btn").addEventListener("click", () => { const m = audio.toggleMute(); $("#mute-btn").textContent = m ? "Sound off" : "Sound on"; });
$("#how-btn").addEventListener("click", () => show("#howto"));
$("#howto-go").addEventListener("click", () => { show("#howto", false); store.set("seenHowto", true); if (app.pendingStart) { app.pendingStart = false; startRun(); } });
$("#play-practice").addEventListener("click", () => {
  audio.init();
  if (!store.get("seenHowto", false)) { app.pendingStart = true; show("#howto"); return; }
  startRun();
});
$("#play-battle").disabled = true;
$("#battle-sub").textContent = "Live matchmaking opens soon";

// Who is signed in (same Shabiki session cookie)
fetch("/api/me", { credentials: "same-origin" }).then(r => r.ok ? r.json() : null).then(me => {
  app.me = me;
  if (me?.signedIn && me.fan) {
    $("#me").classList.add("on"); $("#me-text").textContent = "@" + me.fan.handle;
    if (!store.get("nationChosen", false) && isNation(me.fan.team)) setNation(me.fan.team, false);
  } else { $("#me-text").textContent = "Guest · Sign in"; }
}).catch(() => { $("#me-text").textContent = "Guest"; });

// ---------- Input ----------
const input = createInput(canvas, {
  onAction: (a) => { if (app.mode === "play") app.queue += a; },
  onPause: () => { if (app.mode === "play") pause(); else if (app.mode === "paused") resume(); },
});
$("#skill-btn").addEventListener("pointerdown", (e) => { e.preventDefault(); if (app.mode === "play") app.queue += "K"; });
$("#pause-btn").addEventListener("click", () => pause());
$("#resume-btn").addEventListener("click", () => resume());
$("#restart-btn").addEventListener("click", () => { show("#pause", false); startRun(); });
$("#quit-btn").addEventListener("click", () => { show("#pause", false); toMenu(); });
$("#again-btn").addEventListener("click", () => { show("#results", false); startRun(); });
document.addEventListener("visibilitychange", () => { if (document.hidden && app.mode === "play") pause(); });

// ---------- Run lifecycle ----------
function startRun() {
  store.set("nationChosen", true);
  const tutorial = !store.get("tutorialDone", false);
  app.seed = (Math.random() * 2 ** 32) >>> 0;
  app.run = createRun(makeCourse(app.seed, { tutorial }));
  app.prev = { z: 0, x: 0, y: 0 };
  app.queue = ""; app.log = []; app.acc = 0; app.hintsShown.clear(); app.tutorial = tutorial;
  world.resetRun();
  show("#menu", false); show("#results", false); show("#hud");
  const home = NATION[app.nation];
  $("#hud-flag-a").innerHTML = flagSvg(home.code); $("#hud-name-a").textContent = home.short;
  $("#hud-flag-b").innerHTML = ""; $("#hud-name-b").textContent = "BEST";
  $("#hud-team-b").textContent = store.get("pb", 0).toLocaleString();
  $("#callouts").innerHTML = ""; $("#powers").innerHTML = "";
  updateHud(true);
  app.mode = "countdown"; app.countT = 3.2; app.lastCount = 4;
  input.enabled = true;
  audio.init(); audio.crowd(0.4);
}
function pause() { if (app.mode !== "play") return; app.mode = "paused"; show("#pause"); audio.crowd(0.1); }
function resume() { show("#pause", false); app.mode = "countdown"; app.countT = 1.2; app.lastCount = 2; app.resuming = true; }
function toMenu() {
  app.mode = "menu"; app.run = null; input.enabled = false;
  show("#hud", false); show("#results", false); show("#countdown", false); show("#menu");
  $("#pb").textContent = store.get("pb", 0).toLocaleString();
}
function finish() {
  app.mode = "results"; input.enabled = false;
  const s = app.run, res = summary(s);
  store.set("tutorialDone", true);
  const pb = store.get("pb", 0), isPb = res.score > pb;
  if (isPb) store.set("pb", res.score);
  audio.whistle(true); audio.crowd(0.9, 1);
  setTimeout(() => {
    if (app.mode !== "results") return;
    show("#hud", false);
    $("#res-kicker").textContent = "Full time · " + NATION[app.nation].name;
    $("#res-title").textContent = isPb ? "New personal best" : res.score > pb * 0.8 ? "Great run" : "Good run";
    $("#res-score").textContent = res.score.toLocaleString();
    $("#res-pb").textContent = isPb ? (pb ? `Beat your best by ${(res.score - pb).toLocaleString()}` : "Your first score is on the board") : `Personal best ${pb.toLocaleString()}`;
    $("#res-pb").classList.toggle("new", isPb);
    $("#res-dist").textContent = res.distance.toLocaleString();
    $("#res-tokens").textContent = res.tokens; $("#res-combo").textContent = res.bestCombo; $("#res-goals").textContent = res.goals;
    $("#res-fc").innerHTML = app.me?.signedIn
      ? "Practice run, saved on this device. <b>Ranked runs and Fan Credit</b> are scored by the Shabiki server."
      : '<b>Playing as a guest.</b> <a class="link" href="/#profile">Sign in on Shabiki</a> to put your runs on the leaderboard.';
    show("#results");
  }, 1600);
}

// ---------- HUD ----------
const fmtClock = (ticks) => { const s = Math.max(0, Math.ceil((MATCH_TICKS - ticks) / HZ)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
let hudCache = {};
function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
function updateHud(force) {
  const s = app.run; if (!s) return;
  if (force) hudCache = {};
  setText("#hud-score", s.score.toLocaleString());
  setText("#hud-team-a", s.score.toLocaleString());
  setText("#hud-tokens", String(s.tokens));
  setText("#hud-clock", fmtClock(s.tick));
  $("#hud-clock").classList.toggle("low", MATCH_TICKS - s.tick < 10 * HZ && s.tick > 0);
  setText("#hud-mult", "x" + comboMult(s).toFixed(1));
  setText("#hud-combo-n", String(s.combo));
  $("#hud-combo").classList.toggle("hot", s.combo >= 8);
  const cd = s.skillCd / (3 * HZ);
  $("#skill-ring").style.strokeDashoffset = String(113.1 * cd);
  $("#skill-btn").classList.toggle("ready", s.skillCd === 0);
  // progress: 0..~1900 m
  const pct = (z) => Math.min(100, (z / 1900) * 100) + "%";
  $("#me-mark").style.left = pct(s.z);
  const pbd = store.get("pbDist", 0); $("#pb-mark").style.left = pct(pbd); $("#pb-mark").hidden = !pbd;
  // power-ups
  const pw = [["x2", s.multi, 8 * HZ, "x2"], ["boost", s.boost, 3 * HZ, "BOOST"], ["shield", s.shield, 10 * HZ, "SHIELD"]].filter(p => p[1] > 0);
  const key = pw.map(p => p[0]).join();
  if (hudCache.pw !== key) { hudCache.pw = key; $("#powers").innerHTML = pw.map(p => `<div class="power ${p[0]}"><span>${p[3]}</span><span class="bar"><i data-p="${p[0]}"></i></span></div>`).join(""); }
  for (const p of pw) { const el = document.querySelector(`[data-p="${p[0]}"]`); if (el) el.style.width = (p[1] / p[2]) * 100 + "%"; }
}
function callout(text, pts, cls = "") {
  const el = document.createElement("div");
  el.className = "callout " + cls;
  el.innerHTML = `${text}${pts ? `<small>+${pts}</small>` : ""}`;
  const box = $("#callouts");
  box.appendChild(el); while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => el.remove(), 950);
}
const HINTS = {
  cone: "Swipe up or press Space to jump the cones",
  bar: "Swipe down or press Shift to slide under",
  def: "Change lanes, or hit SKILL (E) to beat him",
  tackle: "Sliding tackle! Jump over it",
  keeper: "The keeper dives where you are. Switch lanes late, or SKILL to chip him",
};
function tutorialHints(s) {
  if (!app.tutorial || s.z > 260) { if (!$("#hint").hidden && performance.now() > app.hintUntil) show("#hint", false); return; }
  const o = s.course.obstacles.find((o, i) => !s.dyn[i].done && o.z > s.z);
  if (o && o.z - s.z < 30 && !app.hintsShown.has(o.type)) {
    app.hintsShown.add(o.type);
    $("#hint").textContent = HINTS[o.type]; show("#hint"); app.hintUntil = performance.now() + 2600;
  } else if (performance.now() > app.hintUntil) show("#hint", false);
}

// ---------- Events from the sim ----------
function handleEvents(s) {
  if (!s.events.length) return;
  world.onEvents(s.events, s);
  for (const e of s.events) {
    switch (e.e) {
      case "token": audio.token(s.combo); break;
      case "power": audio.power(); callout({ x2: "DOUBLE POINTS", boost: "SPEED BOOST", shield: "SHIELD" }[e.kind]); break;
      case "jump": audio.jump(); break;
      case "slide": audio.slide(); break;
      case "skill": audio.skill(); break;
      case "clear": audio.clear(s.combo); callout(e.label, e.pts); break;
      case "goal": audio.goal(); callout(e.label + "!", e.pts, "big"); break;
      case "hit": audio.hit(); callout({ def: "TACKLED", tackle: "CLIPPED", cone: "TRIPPED", bar: "BLOCKED", keeper: "SAVED" }[e.type], 0, "bad"); if (navigator.vibrate) navigator.vibrate(60); break;
      case "shieldBreak": callout("SHIELD SAVED YOU"); break;
      case "end": finish(); break;
    }
  }
}

// ---------- Loop ----------
let fpsT = 0, fpsN = 0, degraded = false;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - app.last) / 1000; app.last = now;
  if (dt > 0.1) dt = 0.1;
  const s = app.run;
  if (app.mode === "countdown") {
    app.countT -= dt;
    const n = Math.ceil(app.countT - 0.2);
    if (n !== app.lastCount) {
      app.lastCount = n;
      if (n > 0) { show("#countdown"); $("#count-n").textContent = n; $("#count-n").style.animation = "none"; void $("#count-n").offsetWidth; $("#count-n").style.animation = ""; audio.countdown(false); }
      else { $("#count-n").textContent = "GO"; audio.countdown(true); if (!app.resuming) audio.whistle(); }
    }
    if (app.countT <= 0) { show("#countdown", false); app.mode = "play"; app.resuming = false; app.acc = 0; }
  }
  if (app.mode === "play" && s) {
    app.acc += dt;
    while (app.acc >= DT && app.mode === "play") {
      app.prev.z = s.z; app.prev.x = s.x; app.prev.y = s.y;
      const acts = app.queue; app.queue = "";
      for (const a of acts) app.log.push([s.tick, a]);
      step(s, acts);
      handleEvents(s);
      app.acc -= DT;
    }
    updateHud();
    tutorialHints(s);
    audio.crowd(0.5, world.hype);
    if (s.z > store.get("pbDist", 0) && s.done) store.set("pbDist", Math.floor(s.z));
    // Adaptive quality: if the first seconds run slow, drop resolution
    fpsT += dt; fpsN++;
    if (!degraded && fpsT > 3) { if (fpsN / fpsT < 40) { world.renderer.setPixelRatio(1); world.resize(); degraded = true; } fpsT = 0; fpsN = 0; }
  }
  const alpha = app.mode === "play" ? app.acc / DT : 1;
  const menu = app.mode === "menu" || !s;
  world.render(menu ? null : s, app.prev, alpha, dt, { menu, menuZ: 15, ready: app.mode === "countdown" && s && s.tick === 0, showcase: app.mode === "results" && !$("#results").hidden });
}
// Test hook (only with ?debug in the URL): lets automated tests fast-forward a run
if (new URLSearchParams(location.search).has("debug")) {
  window.__sr = { app, ff(seconds) { const s = app.run; if (!s) return; for (let i = 0; i < seconds * HZ && !s.done; i++) { step(s, ""); handleEvents(s); } app.prev.z = s.z; app.prev.x = s.x; app.prev.y = s.y; } };
}
// First frame then reveal the menu
requestAnimationFrame((t) => { app.last = t; show("#loading", false); show("#menu"); requestAnimationFrame(frame); });
