// Leaderboard and nation pages for Stadium Rush (data from /api/game)
import { NATIONS, NATION, isNation } from "./sim/nations.js";
import { flagSvg } from "./ui/flags.js";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = (n) => Number(n || 0).toLocaleString();
async function get(qs) {
  const r = await fetch("/api/game?" + qs, { credentials: "same-origin" });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Couldn't load this");
  return d;
}
const nationLink = (code) => `/games/stadium-rush/nation.html?c=${code}`;

// ---------- Leaderboards ----------
if ($("#board")) {
  const state = { scope: "nations", period: "day", nation: "" };
  const sel = $("#nation-filter");
  sel.insertAdjacentHTML("beforeend", NATIONS.map(n => `<option value="${n.code}">${n.name}</option>`).join(""));
  const params = new URLSearchParams(location.search);
  if (params.get("scope") === "players") state.scope = "players";
  if (isNation(params.get("nation"))) { state.nation = params.get("nation"); sel.value = state.nation; }
  const sync = () => {
    document.querySelectorAll(".tab").forEach(t => t.classList.toggle("on", t.dataset.scope === state.scope));
    document.querySelectorAll("#periods .chip").forEach(c => c.classList.toggle("on", c.dataset.p === state.period));
    sel.hidden = state.scope !== "players";
  };
  async function load() {
    sync();
    $("#board").innerHTML = '<p class="empty">Loading…</p>';
    try {
      const d = await get(`op=leaderboard&scope=${state.scope}&period=${state.period}${state.scope === "players" && state.nation ? "&nation=" + state.nation : ""}`);
      if (state.scope === "nations") {
        $("#board").innerHTML = d.rows.map(r => `<a class="row" href="${nationLink(r.nation)}"><span class="rk">${r.rank}</span>${flagSvg(r.nation)}<span class="nm">${esc(r.name)}<small>${r.played ? `${r.won} won of ${r.played} battles` : "No battles yet"} · ${r.supporters} fan${r.supporters === 1 ? "" : "s"} ran</small></span><span class="sc">${num(r.league)}<small>league pts</small></span></a>`).join("");
        $("#note").textContent = "League points: 3 for a National Battle win, 1 for a draw. Ties are split by battle points (sum of every player's server-checked score; teams are always equal size), then by the supporters' average best run, so a bigger fan base alone doesn't top the table.";
      } else {
        $("#board").innerHTML = d.rows.length ? d.rows.map(r => `<div class="row${r.you ? " you" : ""}"><span class="rk">${r.rank}</span>${flagSvg(r.nation)}<span class="nm">@${esc(r.handle)}<small>${esc(NATION[r.nation]?.name)} · ${r.runs} run${r.runs === 1 ? "" : "s"}</small></span><span class="sc">${num(r.score)}<small>best</small></span></div>`).join("")
          : '<p class="empty">No ranked runs yet. Sign in and play to put your name here.</p>';
        $("#note").textContent = "Only runs checked by the Shabiki server count. Days reset at midnight in Tanzania.";
      }
    } catch (e) { $("#board").innerHTML = `<p class="empty">${esc(e.message)}</p>`; }
  }
  document.querySelectorAll(".tab").forEach(t => t.addEventListener("click", () => { state.scope = t.dataset.scope; load(); }));
  document.querySelectorAll("#periods .chip").forEach(c => c.addEventListener("click", () => { state.period = c.dataset.p; load(); }));
  sel.addEventListener("change", () => { state.nation = sel.value; load(); });
  load();
}

// ---------- Nation page ----------
if ($("#nation")) {
  const code = new URLSearchParams(location.search).get("c");
  (async () => {
    if (!isNation(code)) { $("#nation").innerHTML = '<p class="empty">Unknown country. <a class="link" href="/games/stadium-rush/leaderboard.html">See all nations</a></p>'; return; }
    const n = NATION[code];
    document.title = `${n.name} · Stadium Rush · Shabiki`;
    let d;
    try { d = await get("op=nation&code=" + code); } catch (e) { $("#nation").innerHTML = `<p class="empty">${esc(e.message)}</p>`; return; }
    const s = d.standing || {};
    const battle = (m) => {
      const side = (c, sc) => `<span class="side${m.winner === c ? " w" : ""}">${flagSvg(c)}${esc(NATION[c]?.short || c)} <span class="sc">${num(sc)}</span></span>`;
      return `<div class="battle">${side(m.nation_a, m.team_a)}<small>${m.team_size} v ${m.team_size}${m.ranked ? "" : " · unranked"}</small>${side(m.nation_b, m.team_b)}</div>`;
    };
    $("#nation").innerHTML = `
      <section class="n-hero panel" style="border-color:${n.kit.shirt}55">
        ${flagSvg(code)}
        <div><span class="kicker">National Superfan League</span><h1>${esc(n.name)}</h1>
        <p class="fine">Ranked <b>#${s.rank || "-"}</b> of ${d.nations} nations</p></div>
      </section>
      <div class="n-stats">
        <div><b>${num(s.league)}</b><span>league points</span></div>
        <div><b>${num(s.won)}/${num(s.played)}</b><span>battles won</span></div>
        <div><b>${num(s.battle_points)}</b><span>battle points</span></div>
        <div><b>${num(s.supporters)}</b><span>fans who ran</span></div>
      </div>
      <a class="btn btn-gold" href="/games/stadium-rush/?nation=${code}">Run for ${esc(n.name)}</a>
      <div class="n-grid">
        <section><h2>Recent battles</h2><div class="panel board">${d.recent.length ? d.recent.map(battle).join("") : '<p class="empty">No battles yet. Be the first.</p>'}</div></section>
        <section><h2>Top supporters this week</h2><div class="panel board">${d.topSupporters.length ? d.topSupporters.map(r => `<div class="row${r.you ? " you" : ""}"><span class="rk">${r.rank}</span>${flagSvg(code)}<span class="nm">@${esc(r.handle)}</span><span class="sc">${num(r.score)}</span></div>`).join("") : '<p class="empty">Nobody yet this week.</p>'}</div></section>
      </div>
      <section><h2>Challenges</h2><div class="panel board">${d.challenges.map(c => `<div class="ch"><span>${esc(c.label[0].toUpperCase() + c.label.slice(1))}${c.campaign ? ` · ${esc(c.campaign)}` : ""}</span><b>+${c.fc} FC</b></div>`).join("")}</div>
      <p class="fine note">Fan Credit from Stadium Rush is awarded by the server for checked runs only, once per challenge a day, up to ${d.fcCap} FC a day. Collect it on your Shabiki profile.</p></section>`;
  })();
}
