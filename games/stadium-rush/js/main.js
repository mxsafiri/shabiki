// Stadium Rush: app flow (menu → countdown → run → results), practice and National Battles,
// fixed-step loop, HUD and input wiring.
import { NATIONS, NATION, isNation } from "./sim/nations.js";
import { makeCourse, createRun, step, summary, comboMult, DT, MATCH_TICKS, HZ } from "./sim/sim.js";
import { createWorld, pickQuality } from "./render/world.js";
import { createInput } from "./input.js";
import { createAudio } from "./audio.js";
import { createNet } from "./net.js";
import { flagSvg } from "./ui/flags.js";

const $ = (s) => document.querySelector(s);
const show = (el, on = true) => { (typeof el === "string" ? $(el) : el).hidden = !on; };
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const store = {
  get: (k, d) => { try { const v = localStorage.getItem("sr_" + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem("sr_" + k, JSON.stringify(v)); } catch {} },
};
async function api(path, body) {
  const r = await fetch("/api/" + path, body === undefined ? { credentials: "same-origin" }
    : { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || "Request failed"), { status: r.status, data });
  return data;
}

// ---------- State ----------
const app = {
  mode: "menu",            // menu | queue | lobby | countdown | play | paused | results
  kind: "practice",        // practice | battle
  nation: store.get("nation", "tz"),
  me: null,
  run: null, prev: { z: 0, x: 0, y: 0 }, queue: "", log: [], seed: 0, runId: null,
  acc: 0, last: performance.now(), countT: 0, hintUntil: 0, hintsShown: new Set(),
  battle: null,            // { room, nations, players, startAt (perf ms), snaps: [], team, ended }
};
{ const qn = new URLSearchParams(location.search).get("nation"); if (isNation(qn)) { app.nation = qn; store.set("nationChosen", true); } }
if (!isNation(app.nation)) app.nation = "tz";
const rivalOf = (code) => { const i = NATIONS.findIndex(n => n.code === code); return NATIONS[(i + 1) % NATIONS.length]; };
const opponent = () => app.kind === "battle" && app.battle ? NATION[app.battle.nations.find(n => n !== app.nation)] : rivalOf(app.nation);

// ---------- World ----------
const canvas = $("#stage");
let world, worldKey = "";
function ensureWorld() {
  const away = opponent(), key = app.nation + ":" + away.code;
  if (world && key === worldKey) return;
  if (world) world.renderer.dispose();
  worldKey = key;
  world = createWorld(canvas, { home: NATION[app.nation], away, quality: pickQuality() });
}
try { ensureWorld(); } catch (e) {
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
$("#nations").addEventListener("click", (e) => { const b = e.target.closest(".nation"); if (b) setNation(b.dataset.code, true); });
function setNation(code, chosen) {
  app.nation = code; store.set("nation", code); renderNations(); ensureWorld();
  if (chosen) { store.set("nationChosen", true); if (app.me?.signedIn) api("game?op=profile", { nation: code }).catch(() => {}); }
}
function refreshPb() { $("#pb").textContent = Number(store.get("pb", 0)).toLocaleString(); }
refreshPb();
$("#mute-btn").textContent = audio.muted ? "Sound off" : "Sound on";
$("#mute-btn").addEventListener("click", () => { const m = audio.toggleMute(); $("#mute-btn").textContent = m ? "Sound off" : "Sound on"; });
$("#how-btn").addEventListener("click", () => show("#howto"));
$("#howto-go").addEventListener("click", () => { show("#howto", false); store.set("seenHowto", true); if (app.pendingStart) { app.pendingStart = false; startPractice(); } });
$("#play-practice").addEventListener("click", () => {
  audio.init();
  if (!store.get("seenHowto", false)) { app.pendingStart = true; show("#howto"); return; }
  startPractice();
});
$("#play-battle").addEventListener("click", () => { audio.init(); joinBattle(); });

// Who is signed in (same Shabiki session cookie), and their saved Stadium Rush nation and best
api("game?op=profile").then(p => {
  app.me = p;
  if (p.signedIn) {
    $("#me").classList.add("on"); $("#me-text").textContent = "@" + p.handle;
    if (p.best > store.get("pb", 0)) { store.set("pb", p.best); refreshPb(); }
    if (p.nation && isNation(p.nation) && p.nation !== app.nation) setNation(p.nation, false);
  } else $("#me-text").textContent = "Guest · Sign in";
}).catch(() => {
  // Game API not reachable (e.g. no database locally): fall back to the plain profile check
  api("me").then(me => { app.me = me?.signedIn ? { signedIn: true, handle: me.fan?.handle } : { signedIn: false }; $("#me-text").textContent = app.me.signedIn ? "@" + app.me.handle : "Guest · Sign in"; $("#me").classList.toggle("on", !!app.me.signedIn); })
    .catch(() => { $("#me-text").textContent = "Guest"; });
});

// ---------- Input ----------
const input = createInput(canvas, {
  onAction: (a) => { if (app.mode === "play") app.queue += a; },
  onPause: () => { if (app.mode === "play") pause(); else if (app.mode === "paused") resume(); },
});
$("#skill-btn").addEventListener("pointerdown", (e) => { e.preventDefault(); if (app.mode === "play") app.queue += "K"; });
$("#pause-btn").addEventListener("click", () => pause());
$("#resume-btn").addEventListener("click", () => resume());
$("#restart-btn").addEventListener("click", () => { show("#pause", false); startPractice(); });
$("#quit-btn").addEventListener("click", () => { show("#pause", false); toMenu(); });
$("#again-btn").addEventListener("click", () => { show("#results", false); if (app.kind === "battle") joinBattle(); else startPractice(); });
document.addEventListener("visibilitychange", () => { if (document.hidden && app.mode === "play" && app.kind === "practice") pause(); });

// ---------- Shared run setup ----------
function beginRun(seed, { tutorial = false } = {}) {
  ensureWorld();
  app.seed = seed;
  app.run = createRun(makeCourse(seed, { tutorial }));
  app.prev = { z: 0, x: 0, y: 0 };
  app.queue = ""; app.log = []; app.acc = 0; app.hintsShown.clear(); app.tutorial = tutorial;
  world.resetRun();
  for (const id of ["#menu", "#results", "#queue", "#lobby", "#howto"]) show(id, false);
  show("#hud");
  $("#callouts").innerHTML = ""; $("#powers").innerHTML = ""; $("#rival-marks").innerHTML = "";
  input.enabled = true;
  audio.init(); audio.crowd(0.4);
}
function setTeams(a, b, bLabel) {
  $("#hud-flag-a").innerHTML = flagSvg(a.code); $("#hud-name-a").textContent = a.short;
  $("#hud-flag-b").innerHTML = b ? flagSvg(b.code) : ""; $("#hud-name-b").textContent = b ? b.short : bLabel;
}

// ---------- Practice ----------
async function startPractice() {
  app.kind = "practice"; app.battle = null; app.runId = null;
  const tutorial = !store.get("tutorialDone", false);
  let seed = (Math.random() * 2 ** 32) >>> 0;
  // Signed-in fans get the course seed from the server, so the run can be checked and ranked
  if (app.me?.signedIn && !tutorial) {
    try { const r = await api("game?op=run", { action: "start", nation: app.nation }); seed = r.seed; app.runId = r.runId; } catch { app.runId = null; }
  }
  beginRun(seed, { tutorial });
  setTeams(NATION[app.nation], null, "BEST");
  $("#hud-team-b").textContent = Number(store.get("pb", 0)).toLocaleString();
  $("#pause-btn").hidden = false;
  updateHud(true);
  app.mode = "countdown"; app.countT = 3.2; app.lastCount = 4;
}
function pause() { if (app.mode !== "play" || app.kind !== "practice") return; app.mode = "paused"; show("#pause"); audio.crowd(0.1); }
function resume() { show("#pause", false); app.mode = "countdown"; app.countT = 1.2; app.lastCount = 2; app.resuming = true; }
function toMenu() {
  if (net.connected) { net.send({ t: "leave" }); net.close(); }
  app.mode = "menu"; app.run = null; app.battle = null; app.kind = "practice"; input.enabled = false;
  for (const id of ["#hud", "#results", "#countdown", "#queue", "#lobby"]) show(id, false);
  show("#menu"); refreshPb(); ensureWorld();
}

// ---------- National Battle ----------
const net = createNet({
  onMessage: onNet,
  onError: (m) => toast(m.msg),
  onReconnecting: () => toast("Reconnecting…", 4000),
  onClose: (why) => { if (why) toast(why, 4000); if (app.mode === "queue" || app.mode === "lobby") { battleNote(why || "Disconnected"); } },
});
function toast(text, ms = 2500) { const el = $("#net-toast"); el.textContent = text; show(el); clearTimeout(toast.t); toast.t = setTimeout(() => show(el, false), ms); }
function battleNote(text) { $("#q-title").textContent = text; $("#q-sub").textContent = "You can try again or play a practice run."; }
async function joinBattle() {
  app.kind = "battle"; app.mode = "queue";
  show("#menu", false); show("#results", false); show("#queue");
  $("#q-flag").innerHTML = flagSvg(app.nation);
  $("#q-title").textContent = "Connecting…"; $("#q-sub").textContent = "Getting you a seat in the stadium";
  $("#q-counts").innerHTML = "";
  try {
    if (!net.connected) await net.connect();
    net.send({ t: "queue", nation: app.nation });
    $("#q-title").textContent = "Finding a rival nation";
    $("#q-sub").textContent = net.guest ? "Playing as a guest: sign in to save your score" : `Matching @${net.name} with fans from another country`;
  } catch (e) {
    $("#q-title").textContent = e.code === "realtime_off" ? "National Battles open soon" : "Can't reach the match server";
    $("#q-sub").textContent = e.code === "realtime_off" ? "Live matchmaking isn't switched on yet. Play a practice run meanwhile." : e.message;
  }
}
$("#q-cancel").addEventListener("click", () => toMenu());
$("#q-practice").addEventListener("click", () => { if (net.connected) { net.send({ t: "leave" }); net.close(); } show("#queue", false); startPractice(); });
$("#lob-ready").addEventListener("click", () => { net.send({ t: "ready" }); $("#lob-ready").disabled = true; $("#lob-ready").textContent = "Ready ✓"; });

function renderQueue(m) {
  const counts = m.counts || {};
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  $("#q-counts").innerHTML = entries.map(([n, c]) => `<span class="q-chip${n === app.nation ? " me" : ""}">${flagSvg(n)}${NATION[n]?.short || n} · ${c}</span>`).join("");
  const others = entries.filter(([n]) => n !== app.nation).reduce((s, [, c]) => s + c, 0);
  const secs = Math.floor((m.waited || 0) / 1000);
  $("#q-note").textContent = others
    ? "Fans from another nation are waiting. Starting as soon as the teams are balanced."
    : `Nobody from another nation is waiting yet${secs ? ` (${secs}s)` : ""}. Invite a rival or play a practice run meanwhile.`;
}
const avatar = (p) => `<span class="av" style="background:${NATION[p.nation].kit.shirt};color:${NATION[p.nation].kit.trim}">${esc(p.name[0].toUpperCase())}</span>`;
function renderLobby(m) {
  const side = (n) => {
    const ps = m.players.filter(p => p.nation === n);
    return `<div class="side-head">${flagSvg(n)}<b>${NATION[n].name}</b></div>` + ps.map(p =>
      `<div class="pl${p.id === net.id ? " you" : ""}${p.connected === false ? " off" : ""}">${avatar(p)}<span class="nm">${esc(p.name)}${p.guest ? " <small>guest</small>" : ""}</span>${p.ready ? '<span class="ok">✓</span>' : ""}</div>`).join("");
  };
  const mine = m.nations.includes(app.nation) ? app.nation : m.nations[0];
  const other = m.nations.find(n => n !== mine);
  $("#lob-a").innerHTML = side(mine); $("#lob-b").innerHTML = side(other);
  $("#lob-count").textContent = Math.ceil((m.startsIn || 0) / 1000);
}
function onNet(m) {
  switch (m.t) {
    case "queued": if (app.mode === "queue") renderQueue(m); break;
    case "room": {
      if (app.mode === "queue") { app.mode = "lobby"; show("#queue", false); show("#lobby"); $("#lob-ready").disabled = false; $("#lob-ready").textContent = "I'm ready"; audio.whistle(); }
      app.battle = { room: m.id, nations: m.nations, players: m.players };
      if (app.mode === "lobby") renderLobby(m);
      break;
    }
    case "cancelled": toast(m.reason, 4000); app.mode = "queue"; show("#lobby", false); show("#queue"); net.send({ t: "queue", nation: app.nation }); break;
    case "start": startBattle(m); break;
    case "state": onState(m); break;
    case "fix": onFix(m); break;
    case "left": if (app.battle) { const p = app.battle.players.find(p => p.id === m.id); if (p) { p.connected = false; if (app.mode === "play") toast(`${p.name} disconnected`); } } break;
    case "end": onBattleEnd(m); break;
  }
}
function startBattle(m) {
  const fresh = !app.battle || app.battle.room !== m.id || !app.run;
  app.battle = { room: m.id, nations: m.nations, players: m.players, snaps: [], team: {}, ended: false };
  app.battle.startAt = performance.now() + m.startsIn - Math.min(150, net.rtt / 2);
  app.battle.number = Object.fromEntries(m.players.map(p => [p.id, p.number]));
  if (fresh) beginRun(m.seed);
  const home = NATION[app.nation], away = opponent();
  setTeams(home, away);
  $("#hud-team-b").textContent = "0";
  $("#pause-btn").hidden = true;
  // Rejoining mid-match: rebuild our run from the server's record of our inputs
  if (m.log && m.log.length) { app.log = m.log.slice(); resimulate(); }
  $("#rival-marks").innerHTML = m.players.filter(p => p.id !== net.id).map(p => `<i class="rv" data-id="${esc(p.id)}" style="background:${NATION[p.nation].kit.shirt}"></i>`).join("");
  updateHud(true);
  app.mode = m.startsIn > 0 ? "countdown" : "play";
  app.countT = Math.max(0, m.startsIn / 1000); app.lastCount = 99; app.resuming = false;
}
// Replay our logged inputs from the start up to now (used after a server correction or a reconnect)
function resimulate() {
  const target = app.run ? app.run.tick : 0;
  const s = createRun(app.run.course);
  let i = 0;
  while (s.tick < target && !s.done) {
    let acts = ""; while (i < app.log.length && app.log[i][0] === s.tick) acts += app.log[i++][1];
    step(s, acts);
  }
  app.run = s; app.prev = { z: s.z, x: s.x, y: s.y };
}
function onFix(m) {
  // The server applied one of our inputs a little later than we did (it arrived late): match it
  const e = app.log.find(e => e[0] === m.k && e[1] === m.a);
  if (!e) return;
  e[0] = m.at; app.log.sort((a, b) => a[0] - b[0]);
  resimulate();
}
function onState(m) {
  const b = app.battle; if (!b) return;
  b.team = m.team;
  b.snaps.push({ at: performance.now(), k: m.k, p: m.p });
  if (b.snaps.length > 30) b.snaps.shift();
  const mine = m.p.find(p => p[0] === net.id);
  b.serverMe = mine;
}
// Rivals are drawn 150 ms in the past, smoothly between two server snapshots
function rivalsNow() {
  const b = app.battle; if (!b || b.snaps.length === 0) return [];
  const t = performance.now() - 150;
  let i = b.snaps.length - 1;
  while (i > 0 && b.snaps[i - 1].at > t) i--;
  const s1 = b.snaps[i], s0 = b.snaps[Math.max(0, i - 1)];
  const f = s1 === s0 ? 1 : Math.max(0, Math.min(1.2, (t - s0.at) / (s1.at - s0.at)));
  const out = [];
  for (const p1 of s1.p) {
    if (p1[0] === net.id) continue;
    const p0 = s0.p.find(p => p[0] === p1[0]) || p1;
    const pl = b.players.find(p => p.id === p1[0]); if (!pl) continue;
    out.push({ id: p1[0], nation: NATION[pl.nation], number: b.number[p1[0]] || 7,
      z: p0[1] + (p1[1] - p0[1]) * f, x: p0[2] + (p1[2] - p0[2]) * f, y: p0[3] + (p1[3] - p0[3]) * f, slide: p1[5] & 1, speed: p1[6], score: p1[4] });
  }
  return out;
}
function onBattleEnd(m) {
  const b = app.battle; if (!b || b.ended) return;
  b.ended = true; b.results = m;
  if (app.mode === "play" || app.mode === "countdown") { app.mode = "results"; input.enabled = false; }
  showResults();
}

// ---------- Results ----------
function finish() {
  app.mode = "results"; input.enabled = false;
  store.set("tutorialDone", true);
  audio.whistle(true); audio.crowd(0.9, 1);
  if (app.kind === "battle") {
    $("#hint").textContent = "Full time! Waiting for the official result…"; show("#hint");
    setTimeout(() => show("#hint", false), 2500);
    if (app.battle?.ended) showResults();
    return;
  }
  const res = summary(app.run);
  const pb = store.get("pb", 0);
  app.lastResult = { res, pb, isPb: res.score > pb, server: null };
  if (res.score > pb) store.set("pb", res.score);
  if (Math.floor(app.run.z) > store.get("pbDist", 0)) store.set("pbDist", Math.floor(app.run.z));
  const submit = app.runId ? api("game?op=run", { action: "finish", runId: app.runId, log: app.log }).then(r => { app.lastResult.server = r; if (r.best > store.get("pb", 0)) store.set("pb", r.best); }).catch(e => { app.lastResult.server = { error: e.message }; }) : Promise.resolve();
  Promise.all([submit, new Promise(r => setTimeout(r, 1600))]).then(() => { if (app.mode === "results") showResults(); });
}
function showResults() {
  show("#hud", false);
  const battle = app.kind === "battle";
  show("#res-battle", battle);
  $("#again-btn").textContent = battle ? "Battle again" : "Play again";
  if (battle) {
    const m = app.battle.results, me = m.players.find(p => p.id === net.id) || { score: app.run ? app.run.score : 0, rank: "-" };
    const myNation = app.nation, other = m.nations.find(n => n !== myNation) || m.nations[1];
    const won = m.winner === myNation, draw = !m.winner;
    $("#res-kicker").textContent = "Full time · National Battle";
    $("#res-title").textContent = draw ? "It's a draw" : `${NATION[m.winner].name} win${won ? "!" : ""}`;
    $("#res-score").textContent = me.score.toLocaleString();
    $("#res-pb").textContent = `You finished #${me.rank} of ${m.players.length}`;
    $("#res-pb").classList.toggle("new", me.rank === 1);
    $("#res-teams").innerHTML = [myNation, other].map(n => `<div class="res-team${m.winner === n ? " win" : ""}">${flagSvg(n)}<b>${(m.team[n] || 0).toLocaleString()}</b><span>${NATION[n].name}${m.winner === n ? " · winner" : ""}</span></div>`).join("");
    $("#res-rank").innerHTML = m.players.map(p => `<li class="${p.id === net.id ? "you" : ""}"><span class="r">${p.rank}</span>${flagSvg(p.nation)}<span>${esc(p.name)}${p.guest ? " <small>guest</small>" : ""}${p.connected ? "" : " <small>left</small>"}</span><span class="s">${p.score.toLocaleString()}</span></li>`).join("");
    const stats = me.distance !== undefined ? me : summary(app.run);
    $("#res-dist").textContent = (stats.distance || 0).toLocaleString(); $("#res-tokens").textContent = stats.tokens || 0; $("#res-combo").textContent = stats.bestCombo || 0; $("#res-goals").textContent = stats.goals || 0;
    $("#res-fc").innerHTML = rewardText(me.reward, net.guest);
    if (won) { audio.goal(); world.burst(app.run?.x || 0, 2, (app.run?.z || 0) + 2, 80, [NATION[myNation].kit.shirt, NATION[myNation].kit.trim, "#ffd400"], 8, 7, 6); }
  } else {
    const { res, pb, isPb, server } = app.lastResult;
    $("#res-kicker").textContent = "Full time · " + NATION[app.nation].name;
    $("#res-title").textContent = isPb ? "New personal best" : res.score > pb * 0.8 ? "Great run" : "Good run";
    $("#res-score").textContent = res.score.toLocaleString();
    $("#res-pb").textContent = isPb ? (pb ? `Beat your best by ${(res.score - pb).toLocaleString()}` : "Your first score is on the board") : `Personal best ${pb.toLocaleString()}`;
    $("#res-pb").classList.toggle("new", isPb);
    $("#res-dist").textContent = res.distance.toLocaleString();
    $("#res-tokens").textContent = res.tokens; $("#res-combo").textContent = res.bestCombo; $("#res-goals").textContent = res.goals;
    if (!app.me?.signedIn) $("#res-fc").innerHTML = '<b>Playing as a guest.</b> <a class="link" href="/#profile">Sign in on Shabiki</a> to put your runs on the leaderboard and earn Fan Credit.';
    else if (!app.runId) $("#res-fc").innerHTML = app.tutorial ? "Tutorial run, not ranked. Your next run counts." : "This run couldn't be checked by the server, so it isn't ranked.";
    else if (server?.error) $("#res-fc").innerHTML = "Couldn't save this run: " + esc(server.error);
    else if (server) $("#res-fc").innerHTML = (server.rank ? `<b>#${server.rank}</b> on today's ${NATION[app.nation].name} board. ` : "") + rewardText(server.reward, false);
  }
  show("#results");
}
function rewardText(reward, guest) {
  if (guest) return '<b>Guest run.</b> <a class="link" href="/#profile">Sign in on Shabiki</a> to save scores and earn Fan Credit.';
  if (!reward) return "Score saved. No Fan Credit for this one.";
  if (reward.fc > 0) return `<b>+${reward.fc} FC</b> ${esc(reward.label || "earned")}. Collect it on your Shabiki profile.`;
  return esc(reward.note || "Score saved.");
}

// ---------- HUD ----------
const fmtClock = (ticks) => { const s = Math.max(0, Math.ceil((MATCH_TICKS - ticks) / HZ)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
let hudCache = {};
function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
const pct = (z) => Math.min(100, (z / 1900) * 100) + "%";
function updateHud(force) {
  const s = app.run; if (!s) return;
  if (force) hudCache = {};
  setText("#hud-score", s.score.toLocaleString());
  if (app.kind === "battle" && app.battle) {
    const [a, b] = [app.nation, opponent().code];
    setText("#hud-team-a", (app.battle.team[a] || 0).toLocaleString());
    setText("#hud-team-b", (app.battle.team[b] || 0).toLocaleString());
  } else setText("#hud-team-a", s.score.toLocaleString());
  setText("#hud-tokens", String(s.tokens));
  setText("#hud-clock", fmtClock(s.tick));
  $("#hud-clock").classList.toggle("low", MATCH_TICKS - s.tick < 10 * HZ && s.tick > 0);
  setText("#hud-mult", "x" + comboMult(s).toFixed(1));
  setText("#hud-combo-n", String(s.combo));
  $("#hud-combo").classList.toggle("hot", s.combo >= 8);
  $("#skill-ring").style.strokeDashoffset = String(113.1 * (s.skillCd / (3 * HZ)));
  $("#skill-btn").classList.toggle("ready", s.skillCd === 0);
  $("#me-mark").style.left = pct(s.z);
  const pbd = app.kind === "practice" ? store.get("pbDist", 0) : 0; $("#pb-mark").style.left = pct(pbd); $("#pb-mark").hidden = !pbd;
  const pw = [["x2", s.multi, 8 * HZ, "x2"], ["boost", s.boost, 3 * HZ, "BOOST"], ["shield", s.shield, 10 * HZ, "SHIELD"]].filter(p => p[1] > 0);
  const key = pw.map(p => p[0]).join();
  if (hudCache.pw !== key) { hudCache.pw = key; $("#powers").innerHTML = pw.map(p => `<div class="power ${p[0]}"><span>${p[3]}</span><span class="bar"><i data-p="${p[0]}"></i></span></div>`).join(""); }
  for (const p of pw) { const el = document.querySelector(`[data-p="${p[0]}"]`); if (el) el.style.width = (p[1] / p[2]) * 100 + "%"; }
}
function callout(text, pts, cls = "") {
  const el = document.createElement("div");
  el.className = "callout " + cls;
  el.innerHTML = `${esc(text)}${pts ? `<small>+${pts}</small>` : ""}`;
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
function stepOnce(s) {
  app.prev.z = s.z; app.prev.x = s.x; app.prev.y = s.y;
  const acts = app.queue; app.queue = "";
  for (const a of acts) {
    app.log.push([s.tick, a]);
    if (app.kind === "battle") net.send({ t: "in", k: s.tick, a });
  }
  step(s, acts);
  handleEvents(s);
}

// ---------- Loop ----------
let fpsT = 0, fpsN = 0, degraded = false;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - app.last) / 1000; app.last = now;
  if (dt > 0.1) dt = 0.1;
  const s = app.run;
  if (app.mode === "countdown") {
    if (app.kind === "battle" && app.battle) app.countT = (app.battle.startAt - now) / 1000; else app.countT -= dt;
    const n = Math.ceil(app.countT - 0.2);
    if (n !== app.lastCount) {
      app.lastCount = n;
      if (n > 0 && n <= 3) { show("#countdown"); $("#count-n").textContent = n; $("#count-n").style.animation = "none"; void $("#count-n").offsetWidth; $("#count-n").style.animation = ""; audio.countdown(false); }
      else if (n <= 0) { $("#count-n").textContent = "GO"; audio.countdown(true); if (!app.resuming) audio.whistle(); }
    }
    if (app.countT <= 0) { show("#countdown", false); app.mode = "play"; app.resuming = false; app.acc = 0; }
  }
  if (app.mode === "play" && s) {
    if (app.kind === "battle" && app.battle) {
      // Battles run on the shared clock: catch up to where the match is now
      const target = Math.min(MATCH_TICKS, Math.floor((now - app.battle.startAt) / (1000 * DT)));
      let guard = 0;
      while (s.tick < target && !s.done && guard++ < 600) stepOnce(s);
      app.acc = ((now - app.battle.startAt) / 1000) % DT;
    } else {
      app.acc += dt;
      while (app.acc >= DT && app.mode === "play") { stepOnce(s); app.acc -= DT; }
    }
    updateHud();
    tutorialHints(s);
    audio.crowd(0.5, world.hype);
    if (app.kind === "battle") for (const r of rivalsNow()) { const el = document.querySelector(`.rv[data-id="${CSS.escape(r.id)}"]`); if (el) el.style.left = pct(r.z); }
    fpsT += dt; fpsN++;
    if (!degraded && fpsT > 3) { if (fpsN / fpsT < 40) { world.renderer.setPixelRatio(1); world.resize(); degraded = true; } fpsT = 0; fpsN = 0; }
  }
  const alpha = app.mode === "play" ? Math.min(1, app.acc / DT) : 1;
  const menu = app.mode === "menu" || app.mode === "queue" || app.mode === "lobby" || !s;
  world.render(menu ? null : s, app.prev, alpha, dt, {
    menu, menuZ: 15,
    ready: app.mode === "countdown" && s && s.tick === 0,
    showcase: app.mode === "results" && !$("#results").hidden,
    rivals: app.kind === "battle" && (app.mode === "play" || app.mode === "results") ? rivalsNow() : [],
  });
}

// Test hook (only with ?debug in the URL): lets automated tests fast-forward a practice run
if (new URLSearchParams(location.search).has("debug")) {
  window.__sr = { app, net, ff(seconds) { const s = app.run; if (!s) return; for (let i = 0; i < seconds * HZ && !s.done; i++) stepOnce(s); } };
}
requestAnimationFrame((t) => { app.last = t; show("#loading", false); show("#menu"); requestAnimationFrame(frame); });
