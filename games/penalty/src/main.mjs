// Spot Kick: a penalty shootout for your nation. Menu → shootout (you shoot, then you keep, five each,
// then sudden death) → result. Solo against the computer; the rules live in rules.mjs.
import { NATIONS, nationBy } from "../../stadium-rush/src/shared/nations.mjs";
import { flagSvg } from "../../stadium-rush/src/flags.mjs";
import { pickQuality } from "../../stadium-rush/src/config.mjs";
import { createAudio } from "../../stadium-rush/src/audio.mjs";
import { buzz } from "../../stadium-rush/src/device.mjs";
import { loadCharacters } from "../../stadium-rush/src/render/characters.mjs";
import { createScene } from "./scene.mjs";
import { createShootout, resolveShot, aiShot, aiKeeper } from "./rules.mjs";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const flag = (code, w = 32, h = 22) => flagSvg(code, { w, h });
// Waits count only unpaused time, so pausing freezes the shootout's pacing too
const wait = (ms) => new Promise((r) => {
  let left = ms, last = performance.now();
  const tick = () => { const n = performance.now(); if (!(typeof S !== "undefined" && S.paused)) left -= n - last; last = n; if (left <= 0) r(); else setTimeout(tick, 40); };
  tick();
});

const quality = pickQuality();
const audio = createAudio();
const radio = window.MashabikiRadio;
if (radio) {
  radio.mount($("#radio-slot")); radio.mount($("#radio-slot-pause"), { cls: "rc-wide" });
  radio.onChange((r) => audio.setAmbience(r.on ? 0.3 : 1));
}
const scene = createScene($("#stage"), { quality });
if (/[?&]debug\b/.test(location.search)) window.__sk = { scene, S: null };

// ---------- Kits ----------
// Original kits in flag colours (not official kits). Keepers wear a bright colour that clashes with neither side.
function kitFor(code, number = 10) {
  const k = nationBy(code).kit;
  return { shirt: k[0], shorts: k[1] === "#ffffff" && k[0] === "#ffffff" ? "#0b1530" : k[1], socks: k[0], trim: k[2], number, colors: k };
}
const KEEPER_SHIRTS = ["#c6ff1a", "#ff7a1a", "#9b5cff", "#19e3ff", "#ff4fa3"];
function keeperKit(code, avoid = []) {
  const far = (a, b) => { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const x = p(a), y = p(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) > 120; };
  const shirt = KEEPER_SHIRTS.find((c) => avoid.every((a) => far(c, a))) || "#c6ff1a";
  return { shirt, shorts: "#111827", socks: shirt, trim: "#111827", number: 1, colors: [shirt] };
}

// ---------- State ----------
const S = {
  nation: localStorage.getItem("rush_nation") || "tz", opp: null, so: null, playing: false, paused: false,
  phase: null,               // aim | shooting | keep | keeping | between
  drag: null, keepSide: null, token: 0,
  record: JSON.parse(localStorage.getItem("sk_record") || '{"w":0,"l":0,"streak":0,"best":0}'),
};
if (window.__sk) window.__sk.S = S;

// ---------- Screens ----------
function show(id) { for (const s of ["menu", "pause", "result"]) $("#" + s).hidden = s !== id; }
function renderNations() {
  $("#nation-grid").innerHTML = NATIONS.map((n) => `
    <button class="nation" role="radio" aria-checked="${n.code === S.nation}" data-code="${n.code}" title="${esc(n.name)}">
      <span class="flag">${flag(n.code, 40, 27)}</span>${esc(n.short)}</button>`).join("");
  const r = S.record;
  $("#sk-record").textContent = r.w + r.l ? `Won ${r.w} · Lost ${r.l} · Best streak ${r.best}` : "";
}
$("#nation-grid").addEventListener("click", (e) => {
  const b = e.target.closest("[data-code]"); if (!b) return;
  S.nation = b.dataset.code; localStorage.setItem("rush_nation", S.nation); renderNations(); backdrop();
});
function backdrop() {
  const me = S.nation;
  scene.setTeams({ shooterKit: kitFor(me), keeperKit: keeperKit(me, [nationBy(me).kit[0]]), crowd: [nationBy(me).kit, nationBy(me).kit, [me, me]] });
}

// ---------- HUD ----------
function renderBoard() {
  const so = S.so, me = nationBy(S.nation), op = nationBy(S.opp);
  $("#sk-flag-a").innerHTML = flag(me.code); $("#sk-flag-b").innerHTML = flag(op.code);
  $("#sk-name-a").textContent = me.short; $("#sk-name-b").textContent = op.short;
  $("#sk-score-a").textContent = so.goals(0); $("#sk-score-b").textContent = so.goals(1);
  const next = so.over() ? -1 : so.next();
  for (const t of [0, 1]) {
    const k = so.kicks[t], n = Math.max(5, so.kicks[0].length, so.kicks[1].length);
    const shown = n > 5 ? k.slice(-5) : k;                       // sudden death: last five
    const dots = []; for (let i = 0; i < Math.min(5, n); i++) {
      const v = shown[i]; dots.push(`<i class="${v === true ? "g" : v === false ? "m" : i === shown.length && next === t ? "now" : ""}"></i>`);
    }
    $(t ? "#sk-dots-b" : "#sk-dots-a").innerHTML = dots.join("");
  }
}
let bannerTimer = 0;
function banner(text, cls = "", sub = "", ms = 1500) {
  const b = $("#sk-banner");
  b.className = "sk-banner " + cls; b.innerHTML = esc(text) + (sub ? `<small>${esc(sub)}</small>` : "");
  b.hidden = false; void b.offsetWidth; b.style.animation = "none"; void b.offsetWidth; b.style.animation = "";
  clearTimeout(bannerTimer); bannerTimer = setTimeout(() => { b.hidden = true; }, ms);
}
const hint = (html) => { $("#sk-hint").innerHTML = html; };

// ---------- Match flow ----------
function pickOpponent() {
  const others = NATIONS.filter((n) => n.code !== S.nation);
  return others[Math.floor(Math.random() * others.length)].code;
}
async function startMatch() {
  audio.init();
  S.opp = pickOpponent(); S.so = createShootout(); S.playing = true; S.paused = false; S.token++;
  show(null); $("#hud").hidden = false;
  renderBoard();
  const me = nationBy(S.nation), op = nationBy(S.opp);
  banner(`${me.short} v ${op.short}`, "", "Penalty shootout", 1400);
  audio.crowdLevel(0.3); audio.whistle(true);
  await wait(1500);
  nextKick();
}

function nextKick() {
  if (!S.playing) return;
  const so = S.so, team = so.next();
  const me = S.nation, op = S.opp;
  const n = so.kicks[team].length;
  if (team === 0) {
    scene.setTeams({ shooterKit: kitFor(me, [10, 9, 7, 11, 8][n % 5]), keeperKit: keeperKit(op, [nationBy(me).kit[0], nationBy(op).kit[0]]), crowd: [nationBy(me).kit, nationBy(op).kit, [me, op]] });
    S.phase = "aim"; $("#sk-keep").hidden = true; $("#hud").classList.remove("keeping");
    hint(so.suddenDeath() ? "<b>Sudden death.</b> Swipe up to shoot" : "<b>Your kick.</b> Swipe up toward your spot");
  } else {
    scene.setTeams({ shooterKit: kitFor(op, [9, 10, 7, 11, 4][n % 5]), keeperKit: keeperKit(me, [nationBy(me).kit[0], nationBy(op).kit[0]]), crowd: [nationBy(me).kit, nationBy(op).kit, [me, op]] });
    S.phase = "keep"; S.keepSide = null;
    for (const b of document.querySelectorAll("#sk-keep button")) b.classList.remove("on");
    $("#sk-keep").hidden = false; $("#hud").classList.add("keeping");
    hint("<b>Save it!</b> Pick a side before the strike");
    const token = S.token;
    wait(1300).then(() => { if (token === S.token && S.playing) aiKick(); });
  }
  renderBoard();
}

// You shoot: the computer keeper guesses a side
function takeShot(shot) {
  if (S.phase !== "aim") return;
  S.phase = "shooting"; hint("");
  const side = aiKeeper(Math.random, shot, { round: S.so.round() });
  const outcome = resolveShot(shot, { side, reach: S.so.suddenDeath() ? 1.05 : 1 });
  audio.whistle();
  scene.shoot(shot, outcome, side, {
    onContact: () => { audio.kick(); buzz(25); },
    onArrive: (o) => done(0, o),
  });
}

// The computer shoots: you choose the dive (until just after the strike)
function aiKick() {
  if (S.phase !== "keep") return;
  S.phase = "keeping";
  const shot = aiShot(Math.random, { nerves: S.so.suddenDeath() ? 0.05 : 0 });
  audio.whistle();
  scene.shoot(shot, (side) => resolveShot(shot, { side: side ?? 0, reach: 1 }), S.keepSide ?? 0, {
    react: 0.12,
    onContact: () => { audio.kick(); setTimeout(() => { $("#sk-keep").hidden = true; }, 150); },
    onArrive: (o) => done(1, o),
  });
}
function chooseSide(side) {
  if (S.phase !== "keep" && S.phase !== "keeping") return;
  S.keepSide = side; scene.setKeeperSide(side); buzz(12);
  for (const b of document.querySelectorAll("#sk-keep button")) b.classList.toggle("on", Number(b.dataset.side) === side);
}

async function done(team, outcome) {
  const scored = outcome === "goal";
  S.so.record(team, scored);
  S.phase = "between"; hint("");
  const mine = team === 0;
  if (scored) { audio.goal(); scene.cheer(3); if (mine) buzz([30, 40, 60]); }
  else if (outcome === "save") { audio.save(); if (!mine) { scene.cheer(2.5); buzz([30, 40, 60]); } }
  else { audio.save(); if (!mine) scene.cheer(2); }
  scene.shake(scored || outcome === "post" ? 0.35 : 0.2);
  const word = { goal: "Goal!", save: "Saved!", post: "Post!", wide: "Wide!", over: "Over!" }[outcome];
  const cls = scored ? (mine ? "goal" : "miss") : outcome === "save" ? "save" : mine ? "miss" : "save";
  const sub = mine ? (scored ? "Top bins" : outcome === "save" ? "Keeper guessed right" : "So close") : scored ? "They score" : "You keep your nation alive";
  banner(word, cls, sub);
  renderBoard();
  const token = S.token;
  await wait(2100);
  if (token !== S.token || !S.playing) return;
  if (S.so.over()) return finish();
  scene.resetKick();
  nextKick();
}

function finish() {
  S.playing = false; S.phase = null; $("#hud").hidden = true;
  const won = S.so.winner() === 0;
  const r = S.record;
  if (won) { r.w++; r.streak++; r.best = Math.max(r.best, r.streak); } else { r.l++; r.streak = 0; }
  localStorage.setItem("sk_record", JSON.stringify(r));
  const me = nationBy(S.nation), op = nationBy(S.opp);
  $("#r-eyebrow").textContent = S.so.kicks[0].length > 5 ? "After sudden death" : "Shootout over";
  $("#r-title").textContent = won ? `${me.name} win!` : `${op.name} win`;
  $("#r-final").innerHTML = `<span class="flag">${flag(me.code, 44, 30)}</span>${S.so.goals(0)} – ${S.so.goals(1)}<span class="flag">${flag(op.code, 44, 30)}</span>`;
  $("#r-note").textContent = won ? (r.streak > 1 ? `${r.streak} wins in a row. Best streak: ${r.best}.` : "Your nation thanks you.") : "Shake it off. Run it back.";
  if (won) { audio.goal(); buzz([40, 60, 40, 90]); } else audio.whistle(true);
  show("result"); renderNations();
}

function quit() {
  S.playing = false; S.phase = null; S.token++;
  $("#hud").hidden = true; scene.resetKick(); backdrop(); renderNations(); show("menu");
}

// ---------- Input ----------
// Shoot: drag (swipe) from anywhere and release. Where you release, on the goal, is where you aim;
// the speed of the swipe is the power. A very hard swipe can fly over or wide.
const canvas = $("#stage");
canvas.addEventListener("pointerdown", (e) => {
  audio.init();
  if (S.phase === "keep" || S.phase === "keeping") {               // tap the goal to dive that way
    const p = scene.toGoal(e.clientX, e.clientY);
    if (p) chooseSide(p.x < -1.1 ? -1 : p.x > 1.1 ? 1 : 0);
    return;
  }
  if (S.phase !== "aim" || S.paused) return;
  S.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), pts: [] };
  canvas.setPointerCapture?.(e.pointerId);
});
canvas.addEventListener("pointermove", (e) => {
  const d = S.drag; if (!d || d.id !== e.pointerId) return;
  d.pts.push({ x: e.clientX, y: e.clientY, t: performance.now() }); if (d.pts.length > 6) d.pts.shift();
  if (d.y - e.clientY > 20) scene.showAim(scene.toGoal(e.clientX, e.clientY));
});
const endDrag = (e) => {
  const d = S.drag; if (!d || d.id !== e.pointerId) return;
  S.drag = null; scene.showAim(null);
  const up = d.y - e.clientY, ms = Math.max(30, performance.now() - d.t);
  if (up < 40) { hint("<b>Swipe up</b> toward the goal to shoot"); return; }
  const p = scene.toGoal(e.clientX, e.clientY) || { x: (e.clientX - d.x) / 40, y: 4 };
  // Power from the swipe speed (screen heights per second), with a little scatter that grows with power
  const H = innerHeight, speed = (Math.hypot(e.clientX - d.x, up) / H) / (ms / 1000);
  const power = Math.max(0.3, Math.min(1, speed / 3.2));
  const err = 0.12 + Math.max(0, power - 0.78) * 1.6;
  const g = () => (Math.random() + Math.random() + Math.random() - 1.5) * err;
  // Sideways swipe at the end bends the ball
  const tail = d.pts.length > 2 ? d.pts[d.pts.length - 1].x - d.pts[0].x : 0;
  const curve = Math.max(-0.9, Math.min(0.9, tail / (innerWidth * 0.25))) * 0.6;
  takeShot({ tx: p.x + g(), ty: Math.max(0.12, p.y + g() + (power > 0.92 ? (power - 0.92) * 6 : 0)), power, curve });
};
canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", (e) => { if (S.drag && S.drag.id === e.pointerId) { S.drag = null; scene.showAim(null); } });
for (const b of document.querySelectorAll("#sk-keep button")) b.addEventListener("pointerdown", (e) => { e.preventDefault(); audio.init(); chooseSide(Number(b.dataset.side)); });
addEventListener("keydown", (e) => {
  if (e.code === "Escape" || e.code === "KeyP") { if (S.playing) togglePause(); return; }
  if (S.phase === "keep" || S.phase === "keeping") {
    const side = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1, ArrowDown: 0, KeyS: 0, Space: 0 }[e.code];
    if (side !== undefined) { e.preventDefault(); chooseSide(side); }
  }
});

// ---------- Pause ----------
function togglePause(v = !S.paused) {
  S.paused = v; $("#pause").hidden = !v; scene.setPaused(v);
  $("#p-sound").textContent = `Sound: ${audio.muted ? "off" : "on"}`;
}
$("#btn-pause").addEventListener("click", () => togglePause(true));
$("#p-resume").addEventListener("click", () => togglePause(false));
$("#p-sound").addEventListener("click", () => { audio.setMuted(!audio.muted); $("#p-sound").textContent = `Sound: ${audio.muted ? "off" : "on"}`; });
$("#p-quit").addEventListener("click", () => { togglePause(false); quit(); });
$("#btn-play").addEventListener("click", startMatch);
$("#r-again").addEventListener("click", startMatch);
$("#r-menu").addEventListener("click", quit);

// ---------- Boot ----------
(async function boot() {
  renderNations();
  await Promise.race([loadCharacters(quality), wait(9000)]);
  backdrop();
  show("menu");
  setTimeout(() => $("#boot").classList.add("done"), 250);
})();
