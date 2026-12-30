// Spot Kick: a penalty shootout for your nation. Menu → shootout (you shoot, then you keep, five each,
// then sudden death) → result. Solo against the computer, or online one-on-one against another fan
// (the server keeps both choices secret and decides every kick). The rules live in shared/rules.mjs.
import { NATIONS, CLUBS, nationBy, kindOf, sameKind } from "../../stadium-rush/src/shared/nations.mjs";
import { flagSvg } from "../../stadium-rush/src/flags.mjs";
import { pickQuality } from "../../stadium-rush/src/config.mjs";
import { createAudio } from "../../stadium-rush/src/audio.mjs";
import { buzz } from "../../stadium-rush/src/device.mjs";
import { loadCharacters } from "../../stadium-rush/src/render/characters.mjs";
import { saveForOffline } from "../../stadium-rush/src/offline.mjs";
import { createScene } from "./scene.mjs";
import { createShootout, resolveShot, aiShot, aiKeeper, applyScatter } from "./shared/rules.mjs";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const flag = (code, w = 32, h = 22) => flagSvg(code, { w, h });
// Waits count only unpaused time, so pausing freezes the shootout's pacing too
const wait = (ms) => new Promise((r) => {
  let left = ms, last = performance.now();
  const tick = () => { const n = performance.now(); if (!(typeof S !== "undefined" && S.paused)) left -= n - last; last = n; if (left <= 0) r(); else setTimeout(tick, 40); };
  tick();
});

async function api(path, body) {
  let r;
  try { r = await fetch("/api/rush/" + path, body === undefined ? { credentials: "same-origin" }
    : { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); }
  catch (err) { const e = new Error("You're offline. Play the computer for now."); e.offline = true; throw e; }
  let data = {}; try { data = await r.json(); } catch { /* empty */ }
  if (!r.ok) { const e = new Error(data.error || `Request failed (${r.status})`); e.status = r.status; throw e; }
  return data;
}

const quality = pickQuality();
const audio = createAudio();
const radio = window.MashabikiRadio;
if (radio) {
  radio.mount($("#radio-slot")); radio.mount($("#radio-slot-pause"), { cls: "rc-wide" });
  radio.onChange((r) => audio.setAmbience(r.on ? 0.3 : 1));
}
const scene = createScene($("#stage"), { quality, maxDt: /[?&]realtime\b/.test(location.search) ? 0.4 : 0.05 });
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
  mode: "solo", nextLocal: null, on: null,  // online: { id, me, teams, shown, animating, turn, view, fails }
  record: JSON.parse(localStorage.getItem("sk_record") || '{"w":0,"l":0,"streak":0,"best":0}'),
};
if (window.__sk) window.__sk.S = S;

// ---------- Screens ----------
function show(id) { for (const s of ["menu", "pause", "result", "queue", "boards"]) $("#" + s).hidden = s !== id; }
// Ligi Kuu clubs all season; nations for campaigns like Road to AFCON
function sideTabs() {
  let t = $("#side-tabs");
  if (!t) {
    $("#nation-grid").insertAdjacentHTML("beforebegin", `<div class="side-tabs" id="side-tabs" role="tablist">
      <button type="button" data-kind="club" role="tab">Ligi Kuu</button><button type="button" data-kind="nation" role="tab">Nations</button></div>`);
    t = $("#side-tabs");
    t.addEventListener("click", (e) => { const b = e.target.closest("[data-kind]"); if (b) {
      S.kind = b.dataset.kind;
      if (kindOf(S.nation) !== S.kind) S.nation = localStorage.getItem("rush_last_" + S.kind) || (S.kind === "club" ? CLUBS : NATIONS)[0].code;
      localStorage.setItem("rush_nation", S.nation); renderNations();
    } });
  }
  t.querySelectorAll("[data-kind]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.kind === S.kind)));
}
function renderNations() {
  S.kind = S.kind || kindOf(S.nation) || "club";
  sideTabs();
  const list = S.kind === "club" ? CLUBS : NATIONS;
  $("#nation-grid").classList.toggle("clubs", S.kind === "club");
  $("#nation-grid").innerHTML = list.map((n) => `
    <button class="nation" role="radio" aria-checked="${n.code === S.nation}" data-code="${n.code}" title="${esc(n.name)}">
      <span class="flag">${flag(n.code, 40, 27)}</span>${esc(n.short)}</button>`).join("");
  const r = S.record;
  $("#sk-record").textContent = r.w + r.l ? `Won ${r.w} · Lost ${r.l} · Best streak ${r.best}` : "";
}
$("#nation-grid").addEventListener("click", (e) => {
  const b = e.target.closest("[data-code]"); if (!b) return;
  S.nation = b.dataset.code; localStorage.setItem("rush_nation", S.nation); localStorage.setItem("rush_last_" + kindOf(S.nation), S.nation); renderNations(); backdrop();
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
  const next = so.over() ? -1 : S.mode === "online" ? S.nextLocal : so.next();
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
  const others = sameKind(S.nation).filter((c) => c !== S.nation);
  return others[Math.floor(Math.random() * others.length)];
}
async function startMatch() {
  audio.init();
  S.mode = "solo"; S.on = null;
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
  if (S.mode === "online") return sendShot(shot);
  S.phase = "shooting"; hint("");
  shot = applyScatter(shot, Math.random);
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
  if (S.mode === "online") { if (S.phase !== "keep") return; S.phase = "sent"; sendSide(side); }
  S.keepSide = side; scene.setKeeperSide(side); buzz(12);
  for (const b of document.querySelectorAll("#sk-keep button")) b.classList.toggle("on", Number(b.dataset.side) === side);
}

async function done(team, outcome) {
  react(team, outcome);
  const token = S.token;
  await wait(2100);
  if (token !== S.token || !S.playing) return;
  if (S.so.over()) return finish();
  scene.resetKick();
  nextKick();
}
// Banner, sound and board for a finished kick (team 0 is always you)
function react(team, outcome, timeout) {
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
  let sub = mine ? (scored ? "Top bins" : outcome === "save" ? "Keeper guessed right" : "So close") : scored ? "They score" : "You keep your nation alive";
  if (timeout === "shot") sub = mine ? "Too slow: shoot within the time" : "They ran out of time";
  if (timeout === "save" && scored) sub = mine ? "Their keeper froze" : "Too slow: pick a side in time";
  banner(word, cls, sub);
  renderBoard();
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
  $("#r-note").textContent = won ? (r.streak > 1 ? `${r.streak} wins in a row. Best streak: ${r.best}.` : "Your side thanks you.") : "Shake it off. Run it back.";
  $("#r-again").textContent = "Play again";
  $("#r-points").hidden = false; $("#r-points").innerHTML = "Practice · <b>no points</b>";
  if (won) { audio.goal(); buzz([40, 60, 40, 90]); } else audio.whistle(true);
  show("result"); renderNations();
}

function quit() {
  if (S.mode === "online" && S.on && S.playing) api("pk-forfeit", { matchId: S.on.id }).catch(() => {});
  if (S.on) S.on.stop = true;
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
  // Sideways swipe at the end bends the ball
  const tail = d.pts.length > 2 ? d.pts[d.pts.length - 1].x - d.pts[0].x : 0;
  const curve = Math.max(-0.9, Math.min(0.9, tail / (innerWidth * 0.25))) * 0.6;
  takeShot({ tx: p.x, ty: p.y, power, curve });                 // scatter is added by the rules (or the server, online)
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
  if (S.mode === "online") {                                      // an online shootout can't stop: this is just the menu
    $("#pause").hidden = !v; $("#pause-title").textContent = "Live match"; $("#p-resume").textContent = "Back to the match";
    $("#p-quit").textContent = "Leave (you forfeit)"; return;
  }
  $("#pause-title").textContent = "Paused"; $("#p-resume").textContent = "Resume"; $("#p-quit").textContent = "Quit to menu";
  S.paused = v; $("#pause").hidden = !v; scene.setPaused(v);
  $("#p-sound").textContent = `Sound: ${audio.muted ? "off" : "on"}`;
}
$("#btn-pause").addEventListener("click", () => togglePause(true));
$("#p-resume").addEventListener("click", () => togglePause(false));
$("#p-sound").addEventListener("click", () => { audio.setMuted(!audio.muted); $("#p-sound").textContent = `Sound: ${audio.muted ? "off" : "on"}`; });
$("#p-quit").addEventListener("click", () => { togglePause(false); quit(); });
$("#btn-play").addEventListener("click", startMatch);
$("#btn-online").addEventListener("click", joinQueue);
$("#q-cancel").addEventListener("click", leaveQueue);
$("#q-solo").addEventListener("click", () => { leaveQueue(); startMatch(); });
$("#r-again").addEventListener("click", () => (S.mode === "online" ? joinQueue() : startMatch()));
$("#r-menu").addEventListener("click", quit);

// ---------- Boot ----------
(async function boot() {
  renderNations();
  if (!localStorage.getItem("rush_nation"))   // first visit: start on the club or nation picked on Mashabiki
    api("me").then((m) => { if (m && m.nation) { S.nation = m.nation; S.kind = null; renderNations(); } }).catch(() => {});
  await Promise.race([loadCharacters(quality), wait(9000)]);
  backdrop();
  show("menu");
  setTimeout(() => $("#boot").classList.add("done"), 250);
})();

// ---------- Online: one-on-one against another fan ----------
// The client only sends your aim or your dive. The server adds the scatter, decides the kick and sends
// it back to both fans, who then watch the same kick play out.
const Q = { on: false, timer: 0 };
async function joinQueue() {
  audio.init();
  show("queue"); $(".sk-vs").classList.add("searching"); $("#q-solo").hidden = true; $("#q-signin").hidden = true; $("#q-cancel").hidden = false;
  const me = nationBy(S.nation);
  $("#q-me").innerHTML = `<span class="flag">${flag(me.code, 64, 42)}</span><b>${esc(me.short)}</b><small>You</small>`;
  $("#q-them").innerHTML = `<span class="flag q-unknown">?</span><b>…</b><small>Finding a fan</small>`;
  $("#q-status").textContent = "Finding a fan to face…";
  let who, offline = false; try { who = await api("me"); } catch (e) { who = null; offline = !!e.offline; }
  if (offline) {
    $("#q-status").textContent = "You're offline. Play the computer for now.";
    $("#q-them").innerHTML = `<span class="flag q-unknown">?</span><b>…</b><small>No signal</small>`; $(".sk-vs").classList.remove("searching");
    $("#q-solo").hidden = false; return;
  }
  if (!who || !who.signedIn) {
    $("#q-status").textContent = "Sign in to play fans online";
    $("#q-them").innerHTML = `<span class="flag q-unknown">?</span><b>…</b><small>Sign in first</small>`; $(".sk-vs").classList.remove("searching");
    $("#q-signin").hidden = false; return;
  }
  Q.on = true; queueTick();
}
async function queueTick() {
  if (!Q.on) return;
  let r; try { r = await api("pk-queue", { nation: S.nation }); } catch (e) { r = { state: "error", error: e.message, status: e.status }; }
  if (!Q.on) return;
  if (r.state === "matched") { Q.on = false; return startOnline(r.matchId); }
  if (r.state === "no_opponent") { $("#q-status").textContent = "No fans free right now. Keep waiting, or play the computer."; $("#q-solo").hidden = false; }
  else if (r.state === "error" && r.status === 503) { $("#q-status").textContent = "Live shootouts are switching on. Try again soon."; $("#q-solo").hidden = false; }
  else if (r.state === "error") $("#q-status").textContent = "Connection trouble. Retrying…";
  Q.timer = setTimeout(queueTick, 1500);
}
function leaveQueue() {
  Q.on = false; clearTimeout(Q.timer);
  api("pk-leave", {}).catch(() => {});
  show("menu");
}
addEventListener("pagehide", () => {
  const body = Q.on ? ["pk-leave", "{}"] : S.mode === "online" && S.playing && S.on ? ["pk-forfeit", JSON.stringify({ matchId: S.on.id })] : null;
  if (body) fetch("/api/rush/" + body[0], { method: "POST", keepalive: true, credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: body[1] });
});

async function startOnline(matchId) {
  let v; try { v = await api("pk-match?id=" + matchId); } catch { return show("menu"); }
  const me = v.me, them = 1 - me;
  S.mode = "online"; S.playing = true; S.paused = false; S.token++;
  S.on = { id: matchId, me, teams: v.teams, shown: 0, animating: false, turn: -1, view: v, fails: 0, stop: false };
  S.nation = v.teams[me].nation; S.opp = v.teams[them].nation; S.so = createShootout();
  const vsName = v.teams[them].handle;
  $("#q-them").innerHTML = `<span class="flag">${flag(S.opp, 64, 42)}</span><b>${esc(nationBy(S.opp).short)}</b><small>@${esc(vsName)}</small>`;
  $("#q-status").textContent = "Match found!"; $("#q-cancel").hidden = true; $(".sk-vs").classList.remove("searching");
  await wait(1100);
  show(null); $("#hud").hidden = false;
  S.nextLocal = v.shooter == null ? null : v.shooter === me ? 0 : 1;
  renderBoard();
  banner(`You v @${vsName}`, "", `${nationBy(S.nation).short} v ${nationBy(S.opp).short} · live`, 1600);
  audio.crowdLevel(0.3); audio.whistle(true);
  pollOnline();
}

const local = (team) => (team === S.on.me ? 0 : 1);
async function pollOnline() {
  const on = S.on; if (!on || on.stop) return;
  try { on.view = await api("pk-match?id=" + on.id); on.fails = 0; }
  catch (e) {
    if (e.status === 404 || e.status === 403) { quit(); $("#sk-record").textContent = "That match was closed."; return; }
    if (++on.fails === 4) hint("<b>Connection lost.</b> Reconnecting…");
  }
  if (on.stop) return;
  stepOnline();
  setTimeout(pollOnline, 700);
}
function stepOnline() {
  const on = S.on, v = on.view;
  if (on.animating) return;
  // Fell behind (slow phone, or the tab was in the background): count older kicks straight away, show only the latest
  while (v.kicks.length - on.shown > 1) { S.so.record(local(v.kicks[on.shown].team), v.kicks[on.shown].outcome === "goal"); on.shown++; renderBoard(); }
  if (v.kicks.length > on.shown) return playKick(v.kicks[on.shown]);
  if (v.status === "done") return finishOnline();
  if (v.shooter == null) return;
  S.nextLocal = local(v.shooter);
  if (on.turn !== v.n) {                                         // set up the next kick
    on.turn = v.n; S.keepSide = null; scene.resetKick();
    const team = local(v.shooter), n = S.so.kicks[team].length;
    const sCode = team === 0 ? S.nation : S.opp, kCode = team === 0 ? S.opp : S.nation;
    scene.setTeams({ shooterKit: kitFor(sCode, [10, 9, 7, 11, 8][n % 5]), keeperKit: keeperKit(kCode, [nationBy(S.nation).kit[0], nationBy(S.opp).kit[0]]), crowd: [nationBy(S.nation).kit, nationBy(S.opp).kit, [S.nation, S.opp]] });
    for (const b of document.querySelectorAll("#sk-keep button")) b.classList.remove("on");
    S.phase = "wait"; $("#sk-keep").hidden = true; $("#hud").classList.toggle("keeping", team === 1);
    renderBoard();
  }
  const shooting = v.shooter === on.me, them = "@" + esc(v.teams[1 - on.me].handle);
  const secs = Math.ceil(v.closesInMs / 1000);
  if (v.opensInMs > 0) { hint(shooting ? "<b>Your kick</b> is next…" : `<b>${them}</b> steps up…`); return; }
  if (v.mine === "in" || S.phase === "sent") { hint(`Locked in. Waiting for <b>${them}</b>… ${secs}`); return; }
  if (S.phase === "wait") {
    S.phase = shooting ? "aim" : "keep";
    $("#sk-keep").hidden = shooting;
    if (!shooting) buzz(15);
  }
  hint(shooting ? `<b>${S.so.suddenDeath() ? "Sudden death." : "Your kick."}</b> Swipe up to shoot · ${secs}`
    : `<b>Save it!</b> Pick a side · ${secs}`);
}
async function sendShot(shot) {
  S.phase = "sent"; hint("Locked in…"); buzz(15);
  try { S.on.view = await api("pk-choose", { matchId: S.on.id, n: S.on.turn, shot }); }
  catch (e) { if (e.status !== 409) { S.phase = "aim"; hint("<b>Didn't send.</b> Swipe again"); } }
}
async function sendSide(side) {
  hint("Locked in…");
  try { S.on.view = await api("pk-choose", { matchId: S.on.id, n: S.on.turn, side }); }
  catch (e) { if (e.status !== 409) { S.phase = "keep"; hint("<b>Didn't send.</b> Tap a side again"); } }
}
function playKick(k) {
  const on = S.on; on.animating = true;
  const team = local(k.team), token = S.token;
  if (on.turn !== on.shown) { on.turn = -1; stepOnlineSetup(k); }
  S.phase = "shooting"; hint(""); $("#hud").classList.toggle("keeping", team === 1);
  if (team === 1) scene.setKeeperSide(k.side);
  audio.whistle();
  scene.shoot(k.shot, k.outcome, k.side, {
    react: 0.04,
    onContact: () => { audio.kick(); if (team === 0) buzz(25); setTimeout(() => { $("#sk-keep").hidden = true; }, 150); },
    onArrive: async (o) => {
      react(team, o, k.timeout);
      await wait(2300);
      if (token !== S.token) return;
      on.shown++; on.animating = false; scene.resetKick(); stepOnline();
    },
  });
}
// A kick arrived before this screen set it up (slow connection): put the right players out first
function stepOnlineSetup(k) {
  const team = local(k.team), n = S.so.kicks[team].length;
  const sCode = team === 0 ? S.nation : S.opp, kCode = team === 0 ? S.opp : S.nation;
  scene.resetKick();
  scene.setTeams({ shooterKit: kitFor(sCode, [10, 9, 7, 11, 8][n % 5]), keeperKit: keeperKit(kCode, [nationBy(S.nation).kit[0], nationBy(S.opp).kit[0]]), crowd: [nationBy(S.nation).kit, nationBy(S.opp).kit, [S.nation, S.opp]] });
}
function finishOnline() {
  const on = S.on, v = on.view; on.stop = true;
  S.playing = false; S.phase = null; $("#hud").hidden = true; $("#pause").hidden = true;
  const won = v.winner === on.me, them = v.teams[1 - on.me];
  const me = nationBy(S.nation), op = nationBy(S.opp);
  $("#r-eyebrow").textContent = v.reason === "forfeit" ? "Match over" : v.reason === "idle" ? "No result" : S.so.kicks[0].length > 5 ? "After sudden death" : "Shootout over";
  $("#r-title").textContent = v.reason === "idle" ? "Match abandoned" : won ? `You beat @${them.handle}!` : `@${them.handle} wins`;
  $("#r-final").innerHTML = `<span class="flag">${flag(me.code, 44, 30)}</span>${S.so.goals(0)} – ${S.so.goals(1)}<span class="flag">${flag(op.code, 44, 30)}</span>`;
  $("#r-note").textContent = v.reason === "idle" ? "Nobody took a kick for a while, so the match was stopped." : v.reason === "forfeit" ? (won ? `@${them.handle} left the match. The win is yours.` : "You left the match.") : won ? `${me.name} take the bragging rights.` : "Shake it off. Run it back.";
  $("#r-again").textContent = "Play another fan";
  $("#r-points").hidden = v.myPoints == null;
  $("#r-points").innerHTML = v.myPoints ? `<b>+${v.myPoints}</b> points` : "No points this time";
  if (won) { audio.goal(); buzz([40, 60, 40, 90]); } else audio.whistle(true);
  show("result");
}

// ---------- Leaderboard ----------
const B = { kind: "players", period: "week" };
const fmt = (n) => Number(n || 0).toLocaleString("en");
async function openBoards() {
  show("boards");
  for (const t of document.querySelectorAll("#b-kind .tab")) t.classList.toggle("on", t.dataset.kind === B.kind);
  for (const t of document.querySelectorAll("#b-period .tab")) t.classList.toggle("on", t.dataset.period === B.period);
  const list = $("#board"); list.innerHTML = `<li class="empty">Loading…</li>`;
  try {
    const r = await api(`pk-board?kind=${B.kind}&period=${B.period}`);
    if (B.kind !== "players") {
      list.innerHTML = r.rows.length ? r.rows.map((n, i) => `
        <li class="${n.nation === S.nation ? "me" : ""}"><span class="pos">${i + 1}</span><span class="flag">${flag(n.nation, 32, 21)}</span>
          <span class="nm"><b>${esc(nationBy(n.nation)?.name || n.nation)}</b><span>${fmt(n.fans)} fan${n.fans === 1 ? "" : "s"} · ${fmt(n.points)} pts · ${fmt(n.wins)}W</span></span>
          <span class="pts">${fmt(n.per_fan)}<small>per fan</small></span></li>`).join("") : `<li class="empty">No live shootouts yet. Be the first.</li>`;
      $("#b-note").textContent = "Ranked by points per fan.";
    } else {
      list.innerHTML = r.rows.length ? r.rows.map((p, i) => `
        <li class="${p.me ? "me" : ""}"><span class="pos">${i + 1}</span><span class="flag">${flag(p.nation, 32, 21)}</span>
          <span class="nm"><b>@${esc(p.handle)}</b><span>${fmt(p.wins)}W ${fmt(p.played - p.wins)}L</span></span>
          <span class="pts">${fmt(p.points)}<small>pts</small></span></li>`).join("") : `<li class="empty">No live shootouts yet. Be the first.</li>`;
      $("#b-note").textContent = "Live games only: win 30 · lose 10 · +5 a goal.";
    }
  } catch (e) { list.innerHTML = `<li class="empty">Couldn't load the table (${esc(e.message)})</li>`; }
}
$("#b-kind").addEventListener("click", (e) => { const t = e.target.closest("[data-kind]"); if (t) { B.kind = t.dataset.kind; openBoards(); } });
$("#b-period").addEventListener("click", (e) => { const t = e.target.closest("[data-period]"); if (t) { B.period = t.dataset.period; openBoards(); } });
$("#b-back").addEventListener("click", () => show("menu"));
$("#btn-boards").addEventListener("click", openBoards);
$("#r-boards").addEventListener("click", () => { $("#hud").hidden = true; openBoards(); });

// Live counter: tell Mashabiki this browser is here, about once a minute while the game is open
(function livePing() {
  let vid = ""; try { vid = localStorage.getItem("msb_vid") || ""; if (!vid) { vid = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/[^A-Za-z0-9_-]/g, ""); localStorage.setItem("msb_vid", vid); } } catch {}
  if (!vid) return;
  const tick = () => { if (!document.hidden) fetch("/api/rush/ping", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ vid }) }).catch(() => {}); };
  tick(); setInterval(tick, 60000);
})();

// Save models, textures and fonts so solo games work with no signal (after the game has loaded)
if (document.readyState === "complete") setTimeout(saveForOffline, 3000);
else addEventListener("load", () => setTimeout(saveForOffline, 3000));
