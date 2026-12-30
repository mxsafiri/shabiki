// Mashabiki Match: 4-a-side football for your club or nation. Menu → kick off → 3 minutes → full time.
// Solo against the computer for now; the engine (shared/engine.mjs) is deterministic so online matches
// between fans can replay it on both sides later.
import { NATIONS, CLUBS, nationBy, kindOf, sameKind } from "../../stadium-rush/src/shared/nations.mjs";
import { flagSvg } from "../../stadium-rush/src/flags.mjs";
import { pickQuality } from "../../stadium-rush/src/config.mjs";
import { createAudio } from "../../stadium-rush/src/audio.mjs";
import { buzz } from "../../stadium-rush/src/device.mjs";
import { loadCharacters } from "../../stadium-rush/src/render/characters.mjs";
import { saveForOffline } from "../../stadium-rush/src/offline.mjs";
import { createScene } from "./scene.mjs";
import { createMatch, FORMATS, DT } from "./shared/engine.mjs";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const flag = (code, w = 32, h = 22) => flagSvg(code, { w, h });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const FORMAT = 4, F = FORMATS[FORMAT];
const quality = pickQuality();
const audio = createAudio();
const radio = window.MashabikiRadio;
if (radio) {
  radio.mount($("#radio-slot")); radio.mount($("#radio-slot-pause"), { cls: "rc-wide" });
  radio.onChange((r) => audio.setAmbience(r.on ? 0.3 : 1));
}
const scene = createScene($("#stage"), { quality, format: F });

// ---------- Kits ----------
// Original kits in club or flag colours (not official kits). Keepers wear a colour that clashes with neither side.
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const far = (a, b, d = 120) => { const x = hexRgb(a), y = hexRgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) > d; };
function kitFor(code, number, alt = false) {
  const k = nationBy(code).kit;
  const shirt = alt ? (k[1] === "#ffffff" ? "#ffffff" : k[1]) : k[0];
  const shorts = alt ? k[0] : (k[1] === "#ffffff" && k[0] === "#ffffff" ? "#0b1530" : k[1]);
  return { shirt, shorts, socks: shirt, trim: k[2], number };
}
const KEEPER_SHIRTS = ["#c6ff1a", "#ff7a1a", "#9b5cff", "#19e3ff", "#ff4fa3"];
const keeperKit = (avoid) => { const shirt = KEEPER_SHIRTS.find((c) => avoid.every((a) => far(c, a))) || "#c6ff1a"; return { shirt, shorts: "#111827", socks: shirt, trim: "#111827", number: 1 }; };
const NUMBERS = [1, 4, 7, 10];

// ---------- State ----------
const S = {
  nation: localStorage.getItem("rush_nation") || "simba", kind: null, opp: null,
  level: Number(localStorage.getItem("mt_level") ?? 1), m: null, playing: false, paused: false,
  record: JSON.parse(localStorage.getItem("mt_record") || '{"w":0,"d":0,"l":0,"gf":0,"ga":0}'),
};

function show(id) { for (const s of ["menu", "pause", "result"]) $("#" + s).hidden = s !== id; $("#hud").hidden = id !== null; }

// ---------- Menu ----------
function sideTabs() {
  let t = $("#side-tabs");
  if (!t) {
    $("#nation-grid").insertAdjacentHTML("beforebegin", `<div class="side-tabs" id="side-tabs" role="tablist">
      <button type="button" data-kind="club" role="tab">Ligi Kuu</button><button type="button" data-kind="nation" role="tab">Nations</button></div>`);
    t = $("#side-tabs");
    t.addEventListener("click", (e) => { const b = e.target.closest("[data-kind]"); if (!b) return;
      S.kind = b.dataset.kind;
      if (kindOf(S.nation) !== S.kind) S.nation = localStorage.getItem("rush_last_" + S.kind) || (S.kind === "club" ? CLUBS : NATIONS)[0].code;
      localStorage.setItem("rush_nation", S.nation); renderMenu(); backdrop();
    });
  }
  t.querySelectorAll("[data-kind]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.kind === S.kind)));
}
function renderMenu() {
  if (!nationBy(S.nation)) S.nation = "simba";
  S.kind = S.kind || kindOf(S.nation) || "club";
  sideTabs();
  const list = S.kind === "club" ? CLUBS : NATIONS;
  $("#nation-grid").classList.toggle("clubs", S.kind === "club");
  $("#nation-grid").innerHTML = list.map((n) => `
    <button class="nation" role="radio" aria-checked="${n.code === S.nation}" data-code="${n.code}" title="${esc(n.name)}">
      <span class="flag">${flag(n.code, 40, 27)}</span>${esc(n.short)}</button>`).join("");
  $("#mt-level").querySelectorAll("[data-level]").forEach((b) => b.setAttribute("aria-checked", String(Number(b.dataset.level) === S.level)));
  const r = S.record;
  $("#mt-record").textContent = r.w + r.d + r.l ? `W${r.w} D${r.d} L${r.l} · ${r.gf}–${r.ga}` : "";
}
$("#nation-grid").addEventListener("click", (e) => {
  const b = e.target.closest("[data-code]"); if (!b) return;
  S.nation = b.dataset.code; localStorage.setItem("rush_nation", S.nation); localStorage.setItem("rush_last_" + kindOf(S.nation), S.nation);
  renderMenu(); backdrop();
});
$("#mt-level").addEventListener("click", (e) => {
  const b = e.target.closest("[data-level]"); if (!b) return;
  S.level = Number(b.dataset.level); localStorage.setItem("mt_level", S.level); renderMenu();
});

function pickOpponent() {
  const others = sameKind(S.nation).filter((c) => c !== S.nation);
  return others[Math.floor(Math.random() * others.length)];
}
function teamKits(me, opp) {
  const a = kitFor(me, 0), clash = !far(a.shirt, kitFor(opp, 0).shirt, 110);
  const b0 = kitFor(opp, 0, clash);
  const kits = [];
  for (const [code, base, alt] of [[me, a, false], [opp, b0, clash]]) {
    NUMBERS.forEach((n, i) => kits.push(i === 0
      ? { keeper: true, kit: keeperKit([a.shirt, b0.shirt]) }
      : { keeper: false, kit: kitFor(code, n, alt) }));
  }
  return kits;
}
function backdrop() {
  // Menu backdrop: a demo match between your side and a rival, computer against computer
  S.opp = pickOpponent();
  S.m = createMatch({ seed: "demo" + Date.now(), level: 1, humanTeams: [] });
  scene.setTeams(teamKits(S.nation, S.opp), [nationBy(S.nation).kit, nationBy(S.opp).kit, [S.nation, S.opp]]);
  S.demo = true;
}

// ---------- HUD ----------
function renderBoard() {
  const m = S.m, me = nationBy(S.nation), op = nationBy(S.opp);
  $("#mt-flag-a").innerHTML = flag(me.code); $("#mt-flag-b").innerHTML = flag(op.code);
  $("#mt-name-a").textContent = me.short; $("#mt-name-b").textContent = op.short;
  $("#mt-score-a").textContent = m.score[0]; $("#mt-score-b").textContent = m.score[1];
  const left = Math.ceil(m.timeLeft()), mm = Math.floor(left / 60), ss = String(left % 60).padStart(2, "0");
  $("#mt-clock").textContent = `${mm}:${ss}`;
  $("#mt-clock").classList.toggle("late", left <= 20);
}
let bannerTimer = 0;
function banner(text, cls = "", sub = "", ms = 1600) {
  const b = $("#mt-banner");
  b.className = "sk-banner " + cls; b.innerHTML = esc(text) + (sub ? `<small>${esc(sub)}</small>` : "");
  b.hidden = false; b.style.animation = "none"; void b.offsetWidth; b.style.animation = "";
  clearTimeout(bannerTimer); bannerTimer = setTimeout(() => { b.hidden = true; }, ms);
}
const hint = (html) => { $("#mt-hint").innerHTML = html; };

// ---------- Input ----------
// The stick gives a screen direction (jx right, jy up); the camera decides what that means on the pitch.
const IN = { jx: 0, jy: 0, keys: new Set(), pass: false, shoot: false, power: 0, charging: false, chargeT: 0, tackle: false, switch: false, sprint: false };
if (/[?&]debug\b/.test(location.search)) window.__mt = { S, scene, IN };
const haveBall = () => { const m = S.m; return !!m && m.ball.owner >= 0 && m.ball.owner === m.controlled[0]; };
function pitchInput() {
  let jx = IN.jx, jy = IN.jy;
  const k = IN.keys;
  if (k.has("ArrowLeft") || k.has("a")) jx -= 1; if (k.has("ArrowRight") || k.has("d")) jx += 1;
  if (k.has("ArrowUp") || k.has("w")) jy += 1; if (k.has("ArrowDown") || k.has("s")) jy -= 1;
  const l = Math.hypot(jx, jy); if (l > 1) { jx /= l; jy /= l; }
  // Portrait camera looks toward -z from behind; landscape camera looks across from the +x touchline
  return scene.cam.portrait ? { mx: jx, mz: -jy } : { mx: -jy, mz: -jx };
}

// Joystick: always on screen bottom left. A thumb anywhere on the left side grabs it there;
// if the thumb lands on the stick itself it pushes from the centre at once.
const pad = $("#mt-pad"), stick = $("#mt-stick"), knob = $("#mt-knob");
let stickId = null, sx = 0, sy = 0;
const R = 52;
function stickMove(x, y) {
  let dx = x - sx, dy = y - sy; const l = Math.hypot(dx, dy);
  if (l > R) { dx *= R / l; dy *= R / l; }
  knob.style.transform = `translate(${dx}px, ${dy}px)`;
  const live = l / R > 0.12;                                      // small dead zone in the middle
  IN.jx = live ? dx / R : 0; IN.jy = live ? -dy / R : 0;
}
pad.addEventListener("pointerdown", (e) => {
  if (stickId !== null) return;
  stickId = e.pointerId; pad.setPointerCapture(e.pointerId);
  const home = stick.getBoundingClientRect(), hx = home.left + home.width / 2, hy = home.top + home.height / 2;
  if (Math.hypot(e.clientX - hx, e.clientY - hy) < R * 1.4) { sx = hx; sy = hy; }      // on the stick: push from its centre
  else { sx = e.clientX; sy = e.clientY; const pr = pad.getBoundingClientRect(); stick.style.left = (sx - pr.left) + "px"; stick.style.top = (sy - pr.top) + "px"; }
  stick.classList.add("on"); stickMove(e.clientX, e.clientY);
  audio.init();
});
pad.addEventListener("pointermove", (e) => { if (e.pointerId === stickId) stickMove(e.clientX, e.clientY); });
const stickUp = (e) => { if (e.pointerId !== stickId) return; stickId = null; IN.jx = IN.jy = 0; knob.style.transform = ""; stick.classList.remove("on"); stick.style.left = stick.style.top = ""; };
pad.addEventListener("pointerup", stickUp); pad.addEventListener("pointercancel", stickUp);

// Buttons
function bindBtn(el, down, up) {
  el.addEventListener("pointerdown", (e) => { e.preventDefault(); el.classList.add("on"); audio.init(); down(); });
  const off = (e) => { if (!el.classList.contains("on")) return; el.classList.remove("on"); up && up(); };
  el.addEventListener("pointerup", off); el.addEventListener("pointerleave", off); el.addEventListener("pointercancel", off);
}
// With the ball the big button shoots (hold for power) and the white one passes;
// without it they tackle and switch to the teammate nearest the ball.
const startCharge = () => { if (!haveBall()) { IN.tackle = true; return; } IN.charging = true; IN.chargeT = 0; };
const releaseShot = () => { if (!IN.charging) return; IN.charging = false; IN.power = Math.min(1, 0.25 + IN.chargeT / 0.9); IN.shoot = true; $("#mt-power").style.transform = "scaleY(0)"; };
bindBtn($("#mt-shoot"), startCharge, releaseShot);
bindBtn($("#mt-pass"), () => { if (haveBall()) IN.pass = true; else IN.switch = true; });
bindBtn($("#mt-sprint"), () => { IN.sprint = true; }, () => { IN.sprint = false; });

addEventListener("keydown", (e) => {
  if (!S.playing) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "].includes(k)) e.preventDefault();
  if (e.repeat) return;
  IN.keys.add(k); audio.init();
  if (k === "j" || k === "x") { if (haveBall()) IN.pass = true; else IN.switch = true; }
  if (k === "k" || k === "c" || k === " ") startCharge();
  if (k === "l" || k === "z") IN.tackle = true;
  if (k === "Shift") IN.sprint = true;
  if (k === "Escape" || k === "p") pause();
});
addEventListener("keyup", (e) => {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  IN.keys.delete(k);
  if (k === "k" || k === "c" || k === " ") releaseShot();
  if (k === "Shift") IN.sprint = false;
});

// ---------- Match flow ----------
async function kickOff() {
  audio.init();
  S.opp = S.opp && kindOf(S.opp) === kindOf(S.nation) && S.opp !== S.nation ? S.opp : pickOpponent();
  S.m = createMatch({ seed: `${S.nation}-${S.opp}-${Date.now()}`, format: FORMAT, level: S.level, humanTeams: [0] });
  scene.setTeams(teamKits(S.nation, S.opp), [nationBy(S.nation).kit, nationBy(S.opp).kit, [S.nation, S.opp]]);
  S.demo = false; S.playing = true; S.paused = false; S.ended = false;
  show(null); renderBoard();
  const tip = matchMedia("(pointer: coarse)").matches ? "Joystick moves · <b>Pass</b> · hold <b>Shoot</b>" : "Move: arrows · <b>J</b> pass/switch · hold <b>K</b> shoot · <b>L</b> tackle";
  hint(tip); setTimeout(() => hint(""), 6000);
  banner(`${nationBy(S.nation).short} v ${nationBy(S.opp).short}`, "", "Kick off", 1400);
  audio.whistle && audio.whistle();
}

function onEvents(evs) {
  const m = S.m;
  for (const e of evs) {
    switch (e.type) {
      case "pass": case "shot": audio.kick && audio.kick(); if (e.type === "shot" && m.players[e.id].team === 0) buzz(18); break;
      case "control": audio.touch && audio.touch(); break;
      case "tackle": if (e.won) { audio.hit && audio.hit(); if (m.players[e.on].team === 0 && m.players[e.on].human) buzz(30); } break;
      case "save": audio.save && audio.save(); scene.stadium.cheer(0.8); if (!S.demo) banner(e.caught ? "Saved!" : "Parried!", "miss", "", 900); break;
      case "post": audio.block && audio.block(); if (!S.demo) banner("Off the post!", "miss", "", 900); break;
      case "whistle": audio.whistle && audio.whistle(); break;
      case "goal": {
        audio.goal && audio.goal(); scene.stadium.cheer(3); scene.shake(1);
        if (!S.demo) {
          const side = nationBy(e.team === 0 ? S.nation : S.opp).short;
          banner("GOAL!", e.team === 0 ? "goal" : "miss", `${side} · ${m.score[0]}–${m.score[1]}`, 2200);
          buzz(e.team === 0 ? [40, 50, 80] : 60);
        }
        break;
      }
      case "fulltime": if (!S.demo) fullTime(); break;
    }
  }
}

function fullTime() {
  S.playing = false; S.ended = true;
  const m = S.m, [a, b] = m.score, me = nationBy(S.nation), op = nationBy(S.opp);
  const res = a > b ? "w" : a < b ? "l" : "d";
  const r = S.record; r[res]++; r.gf += a; r.ga += b; localStorage.setItem("mt_record", JSON.stringify(r));
  audio.whistle && audio.whistle();
  $("#r-title").textContent = res === "w" ? `${me.short} win!` : res === "l" ? `${op.short} win` : "A draw";
  $("#r-final").innerHTML = `<span>${flag(me.code, 48, 32)}<b>${esc(me.short)}</b></span><output>${a} – ${b}</output><span><b>${esc(op.short)}</b>${flag(op.code, 48, 32)}</span>`;
  const st = m.stats;
  $("#r-stats").textContent = `Shots ${st.shots[0]}–${st.shots[1]} · Passes ${st.passes[0]}–${st.passes[1]} · Tackles ${st.tackles[0]}–${st.tackles[1]}`;
  setTimeout(() => { show("result"); scene.stadium.cheer(res === "w" ? 3 : 0.5); }, 1200);
}

function pause() { if (!S.playing) return; S.paused = true; show("pause"); }
$("#btn-pause").addEventListener("click", pause);
$("#btn-resume").addEventListener("click", () => { S.paused = false; show(null); });
$("#btn-quit").addEventListener("click", () => { S.playing = false; S.paused = false; show("menu"); renderMenu(); backdrop(); });
$("#btn-play").addEventListener("click", kickOff);
$("#btn-again").addEventListener("click", kickOff);
$("#btn-menu").addEventListener("click", () => { show("menu"); renderMenu(); backdrop(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });

// ---------- Loop ----------
let acc = 0, lastT = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
  const m = S.m;
  if (m && !S.paused) {
    if (IN.charging) { IN.chargeT += dt; $("#mt-power").style.transform = `scaleY(${Math.min(1, 0.25 + IN.chargeT / 0.9)})`; if (IN.chargeT > 1.4) releaseShot(); }
    acc += dt;
    while (acc >= DT) {
      acc -= DT;
      let inputs = [];
      if (S.playing) {
        const d = pitchInput();
        inputs[0] = { ...d, pass: IN.pass, shoot: IN.shoot, power: IN.power, tackle: IN.tackle, switch: IN.switch, sprint: IN.sprint };
        IN.pass = IN.shoot = IN.tackle = IN.switch = false;
      }
      onEvents(m.step(inputs));
      if (S.demo && m.done) backdrop();
    }
    if (S.playing) {
      renderBoard();
      // Button labels follow what they do right now
      const mine = haveBall();
      const sl = mine ? "Shoot" : "Tackle", pl = mine ? "Pass" : "Switch";
      if ($("#mt-shoot-l").textContent !== sl) { $("#mt-shoot-l").textContent = sl; $("#mt-pass-l").textContent = pl; $("#mt-btns").classList.toggle("def", !mine); }
    }
  }
  scene.draw(S.m || { players: [], ball: { x: 0, y: 0, z: 0, owner: -1 }, controlled: [-1, -1], phase: "kickoff" }, dt, now / 1000);
}

// ---------- Boot ----------
(async function boot() {
  renderMenu();
  await Promise.race([loadCharacters(quality), wait(9000)]);
  backdrop();
  show("menu");
  requestAnimationFrame(frame);
  setTimeout(() => $("#boot").classList.add("done"), 250);
})();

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
