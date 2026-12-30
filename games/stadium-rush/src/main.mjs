// Stadium Rush: screens and flow. Menu → (tutorial) → solo run or national battle queue →
// countdown → run → server-verified results → leaderboards / nation pages.
import { NATIONS, CLUBS, nationBy, kindOf, sameKind } from "./shared/nations.mjs";
import { flagSvg } from "./flags.mjs";
import { pickQuality } from "./config.mjs";
import { createAudio } from "./audio.mjs";
import { createHud } from "./hud.mjs";
import { createInput } from "./input.mjs";
import { createGame } from "./game.mjs";
import { loadCharacters } from "./render/characters.mjs";
import { saveForOffline } from "./offline.mjs";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmt = (n) => Number(n || 0).toLocaleString("en-US");
const flag = (code, w = 40, h = 27) => flagSvg(code, { w, h });
const initials = (h) => esc(String(h || "?").slice(0, 2).toUpperCase());

// ---------- API ----------
async function api(path, body) {
  let r;
  try { r = await fetch("/api/rush/" + path, body === undefined ? { credentials: "same-origin" }
    : { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); }
  catch (err) { const e = new Error("You're offline. Solo runs still work."); e.offline = true; throw e; }
  let data = {}; try { data = await r.json(); } catch { /* empty */ }
  if (!r.ok) { const e = new Error(data.error || `Request failed (${r.status})`); e.status = r.status; e.data = data; throw e; }
  return data;
}

// ---------- Setup ----------
const quality = pickQuality();
const audio = createAudio();
// Mashabiki Radio (/radio.js): music instead of the crowd bed while it's on; sound effects stay
const radio = window.MashabikiRadio;
if (radio) {
  radio.mount($("#radio-slot")); radio.mount($("#radio-slot-pause"), { cls: "rc-wide" });
  radio.onChange(r => audio.setAmbience(r.on ? 0.3 : 1));
}
const hud = createHud();
const canvas = $("#stage");
const game = createGame(canvas, { quality, audio, hud });
// Promo capture hook (scripts/record-promo): only with ?promo in the URL
if (/[?&]promo\b/.test(location.search)) window.__rush = game;
const S = { me: null, nation: localStorage.getItem("rush_nation") || "tz", kind: null, mode: null, run: null, match: null, poll: 0, live: 0, others: new Map(), offset: 0 };
const input = createInput(canvas, { onAction: (a) => { audio.init(); game.action(a); }, onPause: () => togglePause(), joy: $("#joy") });

// Touch controls: joystick (default) or swipe only. Swipes on the pitch work either way.
const CTL_KEY = "rush_controls";
let ctl = (() => { try { return localStorage.getItem(CTL_KEY) || "joystick"; } catch { return "joystick"; } })();
function applyControls() {
  document.documentElement.classList.toggle("ctl-joy", ctl === "joystick");
  const label = ctl === "joystick" ? "Joystick" : "Swipe";
  $("#btn-controls").innerHTML = `Controls: <b>${label}</b>`;
  $("#p-controls").textContent = `Controls: ${label}`;
}
function toggleControls() {
  ctl = ctl === "joystick" ? "swipe" : "joystick";
  try { localStorage.setItem(CTL_KEY, ctl); } catch {}
  applyControls();
}
applyControls();
$("#btn-controls").addEventListener("click", toggleControls);
$("#p-controls").addEventListener("click", toggleControls);
$("#btn-skill").addEventListener("pointerdown", (e) => { e.preventDefault(); audio.init(); game.action("K"); });

let toastT = 0;
function toast(msg, ms = 2600) { const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), ms); }
function show(id) { for (const el of document.querySelectorAll(".screen")) el.hidden = el.id !== id; }

function kitFor(code, handle = "") {
  const n = nationBy(code);
  let num = 10; for (const ch of handle) num = (num * 31 + ch.charCodeAt(0)) % 997;
  const k = n.kit;
  return { shirt: k[0], shorts: k[1] === "#ffffff" && k[0] === "#ffffff" ? "#0b1530" : k[1], socks: k[0], trim: k[2], number: handle ? (num % 22) + 2 : 10, colors: k };
}

// Defenders in a battle wear the rival nation's flag colours; if both shirts would look alike,
// the rival switches to its second flag colour (like an away kit)
function rivalKit(rival, mine) {
  const r = kitFor(rival), me = kitFor(mine);
  const near = (a, b) => { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const x = p(a), y = p(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 90; };
  if (!near(r.shirt, me.shirt)) return { ...r, number: 4 };
  const alt = r.colors.find((c) => !near(c, me.shirt)) || "#0b1530";
  return { ...r, shirt: alt, socks: alt, number: 4 };
}

// ---------- Menu ----------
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
}
$("#nation-grid").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-code]"); if (!b) return;
  S.nation = b.dataset.code; localStorage.setItem("rush_nation", S.nation); localStorage.setItem("rush_last_" + kindOf(S.nation), S.nation); renderNations(); menuBackdrop();
  if (S.me && S.me.signedIn && S.me.fan) api("nation", { nation: S.nation }).catch(() => {});
});

function renderWho() {
  const me = S.me;
  if (!me || !me.signedIn) {
    $("#who").innerHTML = `Guest · <a href="/#profile">Sign in</a> to save scores`;
    $("#menu-fine").textContent = "Sign in for verified scores, Fan Credit and battles.";
  } else if (!me.fan) {
    $("#who").innerHTML = `<a href="/#profile">Finish your fan profile</a>`;
    $("#menu-fine").textContent = "Make your fan profile to save scores and join battles.";
  } else {
    const left = me.today.reduce((n, p) => n + (p.perDay - p.used) * p.fc, 0);
    $("#who").innerHTML = `@${esc(me.fan.handle)} · best <b>${fmt(me.best)}</b>`;
    $("#menu-fine").textContent = `Fan Credit still available today: up to ${fmt(left)} FC from skill challenges. Scores are verified on our server.`;
  }
}

function menuBackdrop() {
  if (game.running) return;
  game.prepare({ seed: "menu", kit: kitFor(S.nation, S.me && S.me.fan ? S.me.fan.handle : ""), crowdNations: [S.nation, S.nation] });
}

// "Add to home screen": pwa.js tells us when this phone can install the app
function wireInstall() {
  const b = $("#btn-install"); if (!b) return;
  const hook = () => window.MashabikiApp && window.MashabikiApp.onChange((st) => { b.hidden = !st.canInstall; });
  if (window.MashabikiApp) hook(); else window.addEventListener("load", hook);
  b.addEventListener("click", () => window.MashabikiApp && window.MashabikiApp.install());
}

async function boot() {
  wireInstall();
  renderNations();
  // Realistic players load alongside the account; give up waiting after 9 s and use built-in figures meanwhile
  const chars = Promise.race([loadCharacters(quality), new Promise((r) => setTimeout(r, 9000))]);
  try { S.me = await api("me"); if (S.me.signedIn) localStorage.setItem("rush_me", JSON.stringify(S.me)); }
  catch (e) {
    // Offline: remember who they are (name on the shirt, their side), but nothing gets saved
    let last = null; try { last = JSON.parse(localStorage.getItem("rush_me")); } catch { /* none */ }
    S.me = e.offline && last ? { ...last, offline: true } : { signedIn: false, offline: !!e.offline };
  }
  if (S.me.nation && !localStorage.getItem("rush_nation")) { S.nation = S.me.nation; S.kind = null; }
  await chars;
  renderNations(); renderWho(); menuBackdrop();
  show("menu");
  const deep = new URLSearchParams(location.search);
  if (deep.get("nation") && nationBy(deep.get("nation"))) openNation(deep.get("nation"));
  else if (deep.get("view") === "boards") openBoards();
  setTimeout(() => $("#boot").classList.add("done"), 250);
}

// ---------- Countdown + run ----------
function countdown(startPerf, then) {
  let lastN = null;
  const tick = () => {
    const left = (startPerf - performance.now()) / 1000;
    if (left <= 0) { hud.big("GO!", "", 700); audio.go(); then(); return; }
    const n = Math.ceil(left);
    if (n !== lastN && n <= 3) { lastN = n; hud.big(String(n)); audio.tick(); }
    else if (n > 3 && n !== lastN) { lastN = n; hud.big(String(n), "Kick-off", 0); }
    requestAnimationFrame(tick);
  };
  tick();
}

function startPlay(o) {
  hud.reset(); hud.show(true); show(null);
  input.enable(true);
  game.prepare({ crowdNations: [S.nation, S.nation], ...o });
}

async function startSolo() {
  audio.init();
  if (!localStorage.getItem("rush_tut")) return startTutorial(true);
  const me = S.me;
  if (S.me && S.me.offline && navigator.onLine) { try { S.me = await api("me"); S.me.offline = false; } catch { /* still offline */ } }
  let runId = null, seed = (location.search.match(/[?&]promo=([\w-]+)/) || [])[1] || Math.random().toString(16).slice(2, 14);
  if (me && me.signedIn && me.fan && !me.offline) {
    try { const r = await api("start", { nation: S.nation }); runId = r.runId; seed = r.seed; }
    catch (e) { if (!e.offline) { toast(e.message); return; } }
  }
  const offline = me && (me.offline || (me.signedIn && me.fan && !runId));
  if (!runId) toast(offline ? "Offline run: not saved" : "Guest run: sign in on Mashabiki to save your score");
  S.mode = "solo"; S.run = { runId, seed, offline };
  hud.setTeams(null); hud.track(null);
  startPlay({ seed, kit: kitFor(S.nation, me && me.fan ? me.fan.handle : ""), onEnd: onSoloEnd });
  countdown(performance.now() + 3000, () => game.go());
}

function startTutorial(thenSolo = false) {
  audio.init();
  S.mode = "tutorial"; S.tutThenSolo = thenSolo;
  hud.setTeams(null); hud.track(null);
  startPlay({ tutorial: true, seed: "tutorial", kit: kitFor(S.nation, S.me && S.me.fan ? S.me.fan.handle : ""), onEnd: onTutorialEnd });
  countdown(performance.now() + 1500, () => game.go());
}

function onTutorialEnd() {
  localStorage.setItem("rush_tut", "1");
  input.enable(false);
  hud.show(false);
  $("#r-banner").innerHTML = `<p class="eyebrow">Training complete</p><h2>You're ready</h2>`;
  $("#r-score").textContent = "✓";
  $("#r-stats").innerHTML = "";
  $("#r-pb").textContent = "90 seconds, getting faster. Combos up to x4.";
  $("#r-rewards").innerHTML = `<p class="eyebrow">How you score</p>
    <div class="reward"><span>Distance</span><b>1 / metre</b></div>
    <div class="reward"><span>Tokens</span><b>10 × combo</b></div>
    <div class="reward"><span>Clean jump or slide</span><b>+15</b></div>
    <div class="reward"><span>Skill past a defender</span><b>+40</b></div>
    <div class="reward"><span>Goal</span><b>+150</b></div>`;
  $("#r-table").hidden = true;
  $("#r-again").textContent = "Start your first run";
  S.mode = "tutorial-done";
  show("results");
}

async function onSoloEnd({ summary, inputs }) {
  input.enable(false);
  let res = null, err = null;
  if (S.run.runId) {
    try { res = await api("finish", { runId: S.run.runId, inputs }); }
    catch (e) { err = e; }
  }
  hud.show(false);
  showResults({ summary: res ? res.summary : summary, res, err });
  if (res) { S.me.best = res.best; S.me.today = res.today; renderWho(); }
}

// ---------- Results ----------
function statsHtml(s) {
  const rows = [["Distance", `${fmt(s.distance)} m`], ["Tokens", s.tokens], ["Goals", s.goals], ["Best combo", s.bestCombo], ["Clean moves", s.cleans], ["Hits", s.hits]];
  return rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");
}
function rewardsHtml(res, extra = []) {
  if (!res) return `<p class="eyebrow">Fan Credit</p><div class="reward muted"><span>Sign in to Mashabiki to earn Fan Credit for skill challenges.</span></div>`;
  const all = [...res.rewards, ...extra];
  const earned = all.reduce((n, r) => n + r.fc, 0);
  let h = `<p class="eyebrow">Fan Credit earned</p>`;
  h += all.length ? all.map((r) => `<div class="reward fc"><span>${esc(r.label)}</span><b>+${r.fc} FC</b></div>`).join("") : `<div class="reward muted"><span>No challenge completed this run</span><b>0 FC</b></div>`;
  if (earned) h += `<p class="fine">Verified by our server. Collect it on your <a href="/#profile" style="color:var(--yellow)">Mashabiki profile</a>.</p>`;
  const open = (res.today || []).filter((p) => p.used < p.perDay);
  if (open.length) h += `<p class="eyebrow" style="margin-top:14px">Still open today</p>` + open.map((p) => `<div class="reward muted"><span>${esc(p.label)}</span><b>${p.fc} FC</b></div>`).join("");
  return h;
}
function showResults({ summary, res, err }) {
  $("#r-again").textContent = "Play again";
  $("#r-banner").innerHTML = `<p class="eyebrow">${S.mode === "battle" ? "Side battle" : "Solo run"} · full time</p><h2>${err ? "Run not verified" : res && res.newBest && res.prevBest ? "New personal best!" : "Full time"}</h2>`;
  $("#r-score").textContent = fmt(summary.score);
  $("#r-stats").innerHTML = statsHtml(summary);
  const pb = $("#r-pb"); pb.className = "r-pb";
  if (err) pb.textContent = err.data && err.data.reason === "too_fast" ? "This run ended too quickly to verify." : `Not saved: ${err.message}`;
  else if (res) { pb.textContent = res.newBest ? (res.prevBest ? `Previous best ${fmt(res.prevBest)}` : "Your first verified score") : `Personal best ${fmt(res.best)}`; if (res.newBest) pb.classList.add("new"); }
  else pb.textContent = S.run && S.run.offline ? "Offline run · not saved" : "Guest run · not saved";
  $("#r-rewards").innerHTML = rewardsHtml(res);
  $("#r-table").hidden = true;
  show("results");
}

$("#r-again").addEventListener("click", () => {
  if (S.mode === "tutorial-done") return startSolo();
  if (S.mode === "battle") return joinBattle();
  startSolo();
});
$("#r-boards").addEventListener("click", () => openBoards());

// ---------- National battle ----------
function seatsHtml(list, size, meHandle) {
  let h = "";
  for (let i = 0; i < size; i++) {
    const p = list[i];
    h += p ? `<div class="seat${p.handle === meHandle ? " me" : ""}"><span class="av">${initials(p.handle)}</span><span class="nm">@${esc(p.handle)}</span></div>` : `<div class="seat empty">Open</div>`;
  }
  return `<div class="seats">${h}</div>`;
}
function sideHtml(code, list, size, meHandle, label) {
  const n = nationBy(code);
  return `<div class="s-flag">${n ? flag(code, 64, 42) : `<svg width="64" height="42" viewBox="0 0 64 42"><rect width="64" height="42" rx="4" fill="#1c2d63"/><text x="32" y="28" text-anchor="middle" fill="#9fb0d6" font-size="18" font-weight="900">?</text></svg>`}</div>
    <h3>${n ? esc(n.name) : esc(label || "Searching…")}</h3>${seatsHtml(list, size, meHandle)}`;
}

async function joinBattle() {
  audio.init();
  const me = S.me;
  if (!navigator.onLine || (me && me.offline)) { toast("You're offline. Solo runs still work."); return; }
  if (!me || !me.signedIn) { toast("Sign in on Mashabiki to join battles"); setTimeout(() => { location.href = "/#profile"; }, 1200); return; }
  if (!me.fan) { toast("Create your fan profile first"); setTimeout(() => { location.href = "/#profile"; }, 1200); return; }
  S.mode = "battle"; S.match = null;
  $("#q-status").textContent = "Finding a rival side…";
  $("#q-count").textContent = ""; $("#q-solo").hidden = true;
  $("#q-side-a").innerHTML = sideHtml(S.nation, [{ handle: me.fan.handle }], 4, me.fan.handle);
  $("#q-side-b").innerHTML = sideHtml(null, [], 4, "", "Searching…");
  $("#q-side-b").classList.add("b"); $("#queue").classList.add("searching");
  show("queue");
  clearInterval(S.poll);
  const poll = async () => {
    try {
      const t0 = Date.now();
      const r = await api("queue", { nation: S.nation });
      if (S.mode !== "battle" || S.match) return;
      if (r.state === "matched") { clearInterval(S.poll); onMatched(r.match, t0); return; }
      $("#q-side-a").innerHTML = sideHtml(S.nation, r.mySide, 4, me.fan.handle);
      if (r.opponents) {
        $("#q-side-b").innerHTML = sideHtml(r.opponents.nation, Array.from({ length: r.opponents.n }, () => ({ handle: "fan" })), 4, "").replace(/@fan/g, "Fan ready");
        $("#q-status").textContent = `${nationBy(r.opponents.nation).name} fans are waiting`;
        const left = Math.max(0, r.formsAfter - r.waited);
        $("#q-count").textContent = left > 0 ? `0:${String(left).padStart(2, "0")}` : "…";
      } else {
        $("#q-status").textContent = r.state === "no_opponent" ? "No rival side in the queue right now" : "Finding a rival side…";
        $("#q-count").textContent = "";
      }
      $("#q-solo").hidden = r.state !== "no_opponent";
      $("#q-note").textContent = r.state === "no_opponent" ? "No rivals yet. Stay, or play solo." : "Real fans only. Starts at 4 v 4, or even sides after 20 s.";
    } catch (e) {
      if (e.status === 401 || e.status === 409) { clearInterval(S.poll); toast(e.message); show("menu"); }
      else $("#q-status").textContent = "Connection problem, retrying…";
    }
  };
  poll(); S.poll = setInterval(poll, 1500);
}
function leaveQueue() { clearInterval(S.poll); S.mode = null; api("leave", {}).catch(() => {}); show("menu"); menuBackdrop(); }
$("#q-cancel").addEventListener("click", leaveQueue);
$("#q-solo").addEventListener("click", () => { leaveQueue(); startSolo(); });

function onMatched(m, t0) {
  S.match = m;
  // Server clock offset (half the round trip is a fair guess at latency)
  S.offset = m.serverNow + (Date.now() - t0) / 2 - Date.now();
  $("#queue").classList.remove("searching");
  const meHandle = S.me.fan.handle;
  const A = m.players.filter((p) => p.nation === m.a), B = m.players.filter((p) => p.nation === m.b);
  $("#q-side-a").innerHTML = sideHtml(m.a, A, m.size, meHandle);
  $("#q-side-b").innerHTML = sideHtml(m.b, B, m.size, meHandle);
  $("#q-status").textContent = `${m.size} v ${m.size} · match found`;
  $("#q-solo").hidden = true;
  const mine = m.players.find((p) => p.me);
  S.run = { runId: mine.runId, seed: m.seed, side: mine.nation };
  const startPerf = performance.now() + (m.startsAt - (Date.now() + S.offset));
  const tick = () => {
    if (S.mode !== "battle" || S.match !== m) return;
    const left = Math.ceil((startPerf - performance.now()) / 1000);
    if (left > 3) { $("#q-count").textContent = `0:${String(left).padStart(2, "0")}`; requestAnimationFrame(tick); return; }
    beginBattle(m, startPerf);
  };
  tick();
}

function beginBattle(m, startPerf) {
  const na = nationBy(m.a), nb = nationBy(m.b);
  hud.setTeams(na, nb, flag(m.a, 26, 17), flag(m.b, 26, 17));
  S.others.clear();
  startPlay({
    seed: m.seed, live: true, kit: kitFor(S.run.side, S.me.fan.handle), crowd: [na.kit, nb.kit], crowdNations: [m.a, m.b], onEnd: onBattleEnd,
    defenderKit: rivalKit(S.run.side === m.a ? m.b : m.a, S.run.side),
    opponents: () => opponentList(),
  });
  countdown(startPerf, () => game.go(startPerf));
  clearInterval(S.live);
  S.live = setInterval(sendLive, 250);
}

// Others' positions: received ~4 times a second, extrapolated with their speed in between
function opponentList() {
  const now = performance.now(), out = [];
  for (const o of S.others.values()) {
    if (o.me) continue;
    const age = Math.min(0.6, (now - o.at) / 1000);
    const d = o.status === "running" ? o.d + o.v * age : o.d;
    out.push({ id: o.handle, d, x: o.x, y: o.y, mode: o.status === "running" ? o.mode : "run", speed: o.status === "running" ? o.v : 0, kit: kitFor(o.nation, o.handle) });
  }
  return out;
}

let liveBusy = false, liveFails = 0;
async function sendLive() {
  if (S.mode !== "battle" || !S.match || liveBusy) return;
  const snap = game.state ? game.snapshot() : null; if (!snap) return;
  liveBusy = true;
  try {
    const m = await api("live", { matchId: S.match.id, ...snap });
    liveFails = 0;
    const now = performance.now();
    for (const p of m.players) {
      const prev = S.others.get(p.handle);
      const v = prev && now > prev.at ? Math.max(0, Math.min(30, (p.d - prev.d) / ((now - prev.at) / 1000))) : 14;
      S.others.set(p.handle, { ...p, at: now, v: prev ? prev.v * 0.6 + v * 0.4 : v });
    }
    let a = 0, b = 0; const runners = [];
    for (const p of m.players) {
      const sc = p.score != null ? p.score : p.me ? snap.score : p.liveScore;
      if (p.nation === m.a) a += sc; else b += sc;
      runners.push({ d: p.me ? snap.d : p.d, me: p.me, color: nationBy(p.nation).kit[0] });
    }
    hud.teamScores(a, b); hud.track(runners);
  } catch (e) {
    if (++liveFails === 3) toast("Connection is weak. Keep running, your run still counts.");
  } finally { liveBusy = false; }
}

async function onBattleEnd({ summary, inputs }) {
  clearInterval(S.live);
  input.enable(false);
  const m = S.match;
  let res = null, err = null;
  try { res = await api("finish", { runId: S.run.runId, inputs }); } catch (e) { err = e; }
  hud.show(false);
  showResults({ summary: res ? res.summary : summary, res, err });
  $("#r-banner").innerHTML = `<p class="eyebrow">Side battle · full time</p><h2>Waiting for the final whistle…</h2>`;
  if (res) { S.me.best = res.best; S.me.today = res.today; renderWho(); }
  // Wait until every fan has submitted (or the grace period ends), then show the verified table
  const deadline = Date.now() + 40000;
  const check = async () => {
    try {
      const v = await api(`match?id=${m.id}`);
      renderBattleTable(v, res);
      if (v.status === "finished" || Date.now() > deadline) return;
    } catch { /* retry */ }
    if (S.mode === "battle") setTimeout(check, 2000);
  };
  check();
}

function renderBattleTable(v, res) {
  const na = nationBy(v.a), nb = nationBy(v.b), fin = v.status === "finished";
  const sum = (code) => v.players.filter((p) => p.nation === code).reduce((n, p) => n + (p.score || 0), 0);
  const sa = fin ? v.scoreA : sum(v.a), sb = fin ? v.scoreB : sum(v.b);
  const mySide = S.run.side;
  const title = !fin ? "Waiting for the final whistle…" : v.winner === "draw" ? "It's a draw!" : v.winner === mySide ? `${nationBy(mySide).name} win!` : `${nationBy(v.winner).name} win`;
  $("#r-banner").innerHTML = `<p class="eyebrow">Side battle · ${fin ? "verified result" : "scores coming in"}</p><h2>${esc(title)}</h2>
    <div class="r-flags"><span class="flag">${flag(v.a, 48, 32)}</span><span class="${fin && v.winner === v.a ? "win" : ""}">${fmt(sa)}</span><span style="opacity:.5">–</span><span class="${fin && v.winner === v.b ? "win" : ""}">${fmt(sb)}</span><span class="flag">${flag(v.b, 48, 32)}</span></div>`;
  const ranked = [...v.players].sort((x, y) => (y.score || 0) - (x.score || 0));
  $("#r-table").hidden = false;
  $("#r-table").innerHTML = `<p class="eyebrow">Individual ranking · ${esc(na.name)} v ${esc(nb.name)}</p>` + ranked.map((p, i) => `
    <div class="rank-row${p.me ? " me" : ""}"><span>${i + 1}</span><span class="flag">${flag(p.nation, 24, 16)}</span>
      <span>@${esc(p.handle)}${p.status === "invalid" ? " · not verified" : p.score == null ? " · running…" : ""}</span><output>${p.score == null ? "–" : fmt(p.score)}</output></div>`).join("");
  if (fin && res) $("#r-rewards").innerHTML = rewardsHtml(res, (v.myRewards || []).filter((r) => r.policy === "battle_win"));
}

// ---------- Pause ----------
function togglePause(force) {
  if (!game.running) return;
  const p = force !== undefined ? force : !game.paused;
  game.setPaused(p); input.enable(!p);
  $("#pause").hidden = !p;
  const battle = S.mode === "battle";
  $("#pause-title").textContent = battle ? "Match menu" : "Paused";
  $("#pause-note").textContent = battle ? "The match clock keeps running for everyone." : "";
  $("#p-restart").hidden = battle || S.mode === "tutorial";
  $("#p-quit").textContent = battle ? "Leave the match" : "Quit to menu";
  $("#p-sound").textContent = `Sound: ${audio.muted ? "off" : "on"}`;
}
$("#btn-pause").addEventListener("click", () => togglePause(true));
$("#p-resume").addEventListener("click", () => togglePause(false));
$("#p-sound").addEventListener("click", () => { audio.setMuted(!audio.muted); $("#p-sound").textContent = `Sound: ${audio.muted ? "off" : "on"}`; });
$("#p-restart").addEventListener("click", () => { $("#pause").hidden = true; game.setPaused(false); quitToMenu(); startSolo(); });
$("#p-quit").addEventListener("click", () => { $("#pause").hidden = true; game.setPaused(false); quitToMenu(); });
function quitToMenu() {
  clearInterval(S.live); clearInterval(S.poll);
  S.mode = null; S.match = null; input.enable(false); hud.show(false);
  game.prepare({ seed: "menu", kit: kitFor(S.nation, S.me && S.me.fan ? S.me.fan.handle : ""), crowdNations: [S.nation, S.nation] });
  show("menu");
}
document.addEventListener("visibilitychange", () => { if (document.hidden && game.running && S.mode !== "battle") togglePause(true); });

// ---------- Leaderboards ----------
const B = { kind: "clubs", period: "week" };
async function openBoards() {
  show("boards"); renderBoardTabs();
  const list = $("#board"); list.innerHTML = `<li class="empty">Loading…</li>`;
  try {
    const r = await api(`board?kind=${B.kind}&period=${B.period}`);
    if (B.kind !== "players") {
      list.innerHTML = r.rows.map((n, i) => { const nn = nationBy(n.nation); return `
        <li class="click${n.nation === S.nation ? " me" : ""}" data-nation="${n.nation}"><span class="pos">${i + 1}</span><span class="flag">${flag(n.nation, 32, 21)}</span>
          <span class="nm"><b>${esc(nn.name)}</b><span>${n.w}W ${n.d}D ${n.l}L · ${fmt(n.fans)} fans · avg ${fmt(n.avg)}</span></span>
          <span class="pts">${n.points}<small>pts</small></span></li>`; }).join("");
      $("#b-note").textContent = "Win 3, draw 1. Ties: best average score.";
    } else {
      const meH = S.me && S.me.fan ? S.me.fan.handle : null;
      list.innerHTML = r.rows.length ? r.rows.map((p, i) => `
        <li class="${p.handle === meH ? "me" : ""}"><span class="pos">${i + 1}</span><span class="av">${initials(p.handle)}</span>
          <span class="nm"><b>@${esc(p.handle)}</b><span>${esc(nationBy(p.nation) ? nationBy(p.nation).name : p.nation)} · ${p.runs} run${p.runs === 1 ? "" : "s"}</span></span>
          <span class="pts">${fmt(p.best)}<small>best</small></span></li>`).join("") : `<li class="empty">No verified runs yet. Be the first.</li>`;
      $("#b-note").textContent = "Only runs verified by our server are ranked.";
    }
  } catch (e) { list.innerHTML = `<li class="empty">Couldn't load the table (${esc(e.message)})</li>`; }
}
function renderBoardTabs() {
  for (const t of document.querySelectorAll("#b-kind .tab")) t.classList.toggle("on", t.dataset.kind === B.kind);
  for (const t of document.querySelectorAll("#b-period .tab")) t.classList.toggle("on", t.dataset.period === B.period);
}
$("#b-kind").addEventListener("click", (e) => { const t = e.target.closest("[data-kind]"); if (t) { B.kind = t.dataset.kind; openBoards(); } });
$("#b-period").addEventListener("click", (e) => { const t = e.target.closest("[data-period]"); if (t) { B.period = t.dataset.period; openBoards(); } });
$("#board").addEventListener("click", (e) => { const li = e.target.closest("[data-nation]"); if (li) openNation(li.dataset.nation); });
$("#b-back").addEventListener("click", () => { show("menu"); menuBackdrop(); });
$("#btn-boards").addEventListener("click", openBoards);

async function openNation(code) {
  const n = nationBy(code); show("nation");
  const hero = $("#n-hero");
  hero.style.setProperty("--c1", n.kit[0]); hero.style.setProperty("--c2", n.kit[1] === "#ffffff" ? n.kit[2] : n.kit[1]);
  hero.innerHTML = `<span class="flag">${flag(code, 84, 56)}</span><div><p class="eyebrow">Superfan League</p><h2>${esc(n.name)}</h2><div class="n-stats">Loading…</div></div>`;
  $("#n-fans").innerHTML = ""; $("#n-battles").innerHTML = ""; $("#n-challenges").innerHTML = "";
  try {
    const r = await api(`nation?code=${code}`);
    hero.querySelector(".n-stats").innerHTML = `
      <div><b>#${r.rankWeek}</b><span>This week</span></div><div><b>#${r.rankAll}</b><span>All time</span></div>
      <div><b>${r.all.points}</b><span>League pts</span></div><div><b>${fmt(r.all.fans)}</b><span>Fans played</span></div><div><b>${fmt(r.all.avg)}</b><span>Avg score</span></div>`;
    $("#n-fans").innerHTML = r.topFans.length ? r.topFans.map((p, i) => `<li><span class="pos">${i + 1}</span><span class="av">${initials(p.handle)}</span><span class="nm"><b>@${esc(p.handle)}</b><span>${p.runs} run${p.runs === 1 ? "" : "s"}</span></span><span class="pts">${fmt(p.best)}</span></li>`).join("") : `<li class="empty">No verified runs this week yet</li>`;
    $("#n-battles").innerHTML = r.battles.length ? r.battles.map((b) => `<li><span><span class="flag">${flag(b.vs, 22, 15)}</span> v ${esc(nationBy(b.vs).name)}</span><span>${fmt(b.us)} – ${fmt(b.them)}</span><span class="res ${b.result}">${b.result}</span></li>`).join("") : `<li>No battles yet. Join the queue to start one.</li>`;
    $("#n-challenges").innerHTML = r.challenges.map((c) => `<li><span>${esc(c.label)}${c.perDay > 1 ? ` · up to ${c.perDay}× a day` : " · once a day"}</span><b>${c.fc} FC</b></li>`).join("");
  } catch (e) { hero.querySelector(".n-stats").textContent = e.message; }
}
$("#n-back").addEventListener("click", openBoards);

// ---------- Menu buttons ----------
$("#btn-solo").addEventListener("click", startSolo);
$("#btn-tutorial").addEventListener("click", () => startTutorial(false));
$("#btn-battle").addEventListener("click", joinBattle);
window.addEventListener("beforeunload", () => { if (S.mode === "battle" && !S.match) navigator.sendBeacon && fetch("/api/rush/leave", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: "{}" }); });

boot();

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
