// In-game HUD: DOM overlay updated from the game loop (only when values change).
const $ = (s) => document.querySelector(s);

const PROMPTS = {
  jump: ["Jump the cones", "Stick or swipe up · Space"],
  slide: ["Slide under the bar", "Stick or swipe down · ↓ or Shift"],
  left: ["Change lane", "Stick or swipe left · A or ←"],
  skill: ["Skill move past him", "Tap SKILL · E"],
  shoot: ["Shoot!", "Tap SHOOT · E, when the keeper leaves your lane"],
};

export function createHud() {
  const root = $("#hud"), floats = $("#hud-floats"), center = $("#hud-center"), prompt = $("#hud-prompt");
  const el = {
    score: $("#hud-score"), mult: $("#hud-mult"), combo: $("#hud-combo"), comboN: $("#hud-combo-n"), tokens: $("#hud-tokens"),
    timeSolo: $("#hud-time-solo"), time: $("#hud-time"), clockSolo: $("#hud-clock-solo"), teams: $("#hud-teams"),
    scoreA: $("#hud-score-a"), scoreB: $("#hud-score-b"), double: $("#pu-double"), boost: $("#pu-boost"), shield: $("#pu-shield"),
    skill: $("#btn-skill"), zone: $("#hud-zone"), track: $("#hud-track"),
  };
  const last = {};
  const put = (k, node, v, fn = (n, x) => { n.textContent = x; }) => { if (last[k] !== v) { last[k] = v; fn(node, v); } };
  const fmt = (n) => n.toLocaleString("en-US");
  const clock = (s) => { const t = Math.ceil(s); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; };

  let floatsN = 0;
  function float(text, cls = "gold", minGap = 0) {
    const now = performance.now();
    if (minGap && last.floatT && now - last.floatT < minGap * 1000 && last.floatCls === cls) return;
    last.floatT = now; last.floatCls = cls;
    if (floatsN > 6) return;
    const d = document.createElement("div"); d.className = `float ${cls}`; d.textContent = text;
    d.style.left = `${(Math.random() - 0.5) * 60}px`;
    floats.appendChild(d); floatsN++;
    setTimeout(() => { d.remove(); floatsN--; }, 900);
  }

  function update(h) {
    put("score", el.score, fmt(h.score));
    put("tokens", el.tokens, h.tokens);
    put("mult", el.mult, `x${h.mult}`);
    put("comboN", el.comboN, `${h.combo} combo`);
    put("multCls", el.combo, h.mult, (n, m) => { n.classList.remove("m2", "m3", "m4"); if (m > 1) n.classList.add(`m${m}`); });
    const t = clock(h.timeLeft);
    put("time", el.time, t); put("timeSolo", el.timeSolo, h.tutorial ? "PRACTICE" : t);
    put("low", root, h.timeLeft < 10 && !h.tutorial, (n, v) => { el.time.parentElement.classList.toggle("low", v); el.clockSolo.classList.toggle("low", v); });
    put("double", el.double, h.double, (n, v) => { n.hidden = !v; });
    put("boost", el.boost, h.boost > 0, (n, v) => { n.hidden = !v; });
    put("shield", el.shield, h.shield > 0, (n, v) => { n.hidden = !v; });
    put("skillCool", el.skill, !h.skillReady && !h.inZone, (n, v) => n.classList.toggle("cool", v));
    put("shoot", el.skill, h.inZone, (n, v) => { n.classList.toggle("shoot", v); n.firstElementChild.textContent = v ? "SHOOT" : "SKILL"; });
  }

  function comboUp(m) {
    float(`COMBO x${m}`, m === 4 ? "gold" : m === 3 ? "shield" : "mult");
    el.combo.classList.add("pop"); setTimeout(() => el.combo.classList.remove("pop"), 220);
  }
  function flashCls(c) { root.classList.remove("flash-hit", "flash-mult", "flash-boost", "flash-shield"); void root.offsetWidth; root.classList.add(c); }
  const hit = () => flashCls("flash-hit");
  const flash = (kind) => flashCls(`flash-${kind}`);

  function big(text, sub = "", ms = 900) {
    center.innerHTML = `<span class="pop">${text}</span>${sub ? `<small>${sub}</small>` : ""}`;
    clearTimeout(last.bigT);
    if (ms) last.bigT = setTimeout(() => { center.innerHTML = ""; }, ms);
  }
  const goal = () => big("GOAL!", "+150", 1300);
  function zone(on) { el.zone.hidden = !on; }
  function setPrompt(kind) {
    if (!kind) { prompt.hidden = true; return; }
    const [a, b] = PROMPTS[kind];
    prompt.innerHTML = `<b>${a}</b><span>${b}</span>`; prompt.hidden = false;
  }
  function nudge() { prompt.classList.remove("nudge"); void prompt.offsetWidth; prompt.classList.add("nudge"); }

  /** Battle mode: team colours, flags and scores */
  function setTeams(a, b, flagA, flagB) {
    if (!a) { el.teams.hidden = true; el.clockSolo.hidden = false; return; }
    el.teams.hidden = false; el.clockSolo.hidden = true;
    document.documentElement.style.setProperty("--a", a.kit[0]);
    document.documentElement.style.setProperty("--b", b.kit[0] === a.kit[0] ? b.kit[1] : b.kit[0]);
    $("#hud-name-a").textContent = a.short; $("#hud-name-b").textContent = b.short;
    $("#hud-flag-a").innerHTML = flagA; $("#hud-flag-b").innerHTML = flagB;
  }
  function teamScores(sa, sb) { put("sa", el.scoreA, fmt(sa)); put("sb", el.scoreB, fmt(sb)); }

  /** Progress track: dots for every runner, scaled to the leader */
  function track(runners) {
    if (!runners || runners.length < 2) { el.track.hidden = true; return; }
    el.track.hidden = false;
    const max = Math.max(60, ...runners.map((r) => r.d)) * 1.04;
    let i = 0;
    for (const r of runners) {
      let dot = el.track.children[i + 1];
      if (!dot) { dot = document.createElement("div"); el.track.appendChild(dot); }
      dot.className = `dot${r.me ? " me" : ""}`; dot.style.background = r.color; dot.style.bottom = `${(r.d / max) * 100}%`;
      i++;
    }
    while (el.track.children.length > runners.length + 1) el.track.lastChild.remove();
  }

  function show(v) { root.hidden = !v; if (!v) { center.innerHTML = ""; prompt.hidden = true; el.zone.hidden = true; floats.innerHTML = ""; floatsN = 0; } }
  function reset() { for (const k of Object.keys(last)) delete last[k]; }

  return { update, float, comboUp, hit, flash, goal, big, zone, prompt: setPrompt, nudge, setTeams, teamScores, track, show, reset };
}
