/* =========================================================
   Mashabiki Partner Portal (sketch)
   Invite-only portal for vetted partner businesses.
   Demo only: data is sample data, kept in this browser.
   A real portal runs on the Mashabiki backend: invites, offer
   review queue, voucher ledger and mobile-money payouts.
   ========================================================= */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = n => Number(n).toLocaleString("en-US");
  const tzs = n => "TZS " + fmt(n);
  const toast = html => { const el = document.createElement("div"); el.className = "toast"; el.innerHTML = html; $("#toasts").appendChild(el); setTimeout(() => el.remove(), 3400); };

  const KEY = "mashabiki_portal_v1";
  const FAN_KEY = "shabiki_v1";              // the fan site's saved progress (same browser)
  const MY_OFFER = "o2";                      // Kilimanjaro Grill's live offer on the fan site
  const PAYOUT_PER_REDEMPTION = 6000;         // sample settlement per redeemed voucher

  const seedOffers = () => ([
    { id: "o2", title: "Nyama choma for two", cat: "Food & drink", level: 6000, spots: 12, challenge: "Football quiz", status: "live", views: 18420, attempts: 2210, unlocks: 1290, redeemed: 412, pushed: "Arusha + Dar es Salaam" },
    { id: "k2", title: "Free soda with any grill plate on derby day", cat: "Food & drink", level: 1000, spots: 40, challenge: "Your brand quiz", questions: ["Which day is our derby special?", "What do we grill over?", "Which street are we on?"], status: "review", sent: "Yesterday, 18:40", views: 0, attempts: 0, unlocks: 0, redeemed: 0 },
    { id: "k3", title: "Kids eat free on Sundays", cat: "Food & drink", level: 2000, spots: 20, challenge: "Football quiz", status: "ended", views: 9100, attempts: 1040, unlocks: 610, redeemed: 188 },
  ]);
  const seedCodes = () => ({ "SHB-K9TZ-41": "unused", "SHB-7QWE-18": "unused", "SHB-PL2M-63": "used" });
  let st;
  try { st = JSON.parse(localStorage.getItem(KEY) || "null"); } catch { st = null; }
  if (!st) st = { signedIn: false, offers: seedOffers(), codes: seedCodes(), log: [] };
  const save = () => localStorage.setItem(KEY, JSON.stringify(st));

  // ---------- Login ----------
  const showApp = on => { $("#pp-login").hidden = on; $("#pp-app").hidden = !on; if (on) go(location.hash.slice(1) || "overview"); };
  $("#fill-demo").addEventListener("click", () => { $("#invite-code").value = "KILI-2027"; $("#login-phone").value = "754123456"; });
  $("#login-form").addEventListener("submit", e => {
    e.preventDefault();
    const code = $("#invite-code").value.trim().toUpperCase(), phone = $("#login-phone").value.replace(/\D/g, "");
    if (code !== "KILI-2027") { $("#login-err").textContent = "That invite code isn't valid. Check your welcome message."; return; }
    if (!/^[67]\d{8}$/.test(phone)) { $("#login-err").textContent = "Enter the 9-digit phone number on your invite."; return; }
    $("#login-err").textContent = ""; st.signedIn = true; save(); showApp(true); toast("Karibu, <b>Kilimanjaro Grill</b> 👋");
  });
  $("#logout").addEventListener("click", () => { st.signedIn = false; save(); showApp(false); });

  // ---------- Nav ----------
  const PAGES = { overview, offers, check, fans, payouts, settings };
  function go(page) {
    if (!PAGES[page]) page = "overview";
    try { const fresh = JSON.parse(localStorage.getItem(KEY) || "null"); if (fresh) st = fresh; } catch {}
    $$(".pp-nav button").forEach(b => b.classList.toggle("on", b.dataset.page === page));
    history.replaceState(null, "", "#" + page);
    PAGES[page]();
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  $(".pp-nav").addEventListener("click", e => { const b = e.target.closest("[data-page]"); if (b) go(b.dataset.page); });
  $("#pp-main").addEventListener("click", e => { const g = e.target.closest("[data-go]"); if (g) go(g.dataset.go); });

  const head = (title, sub, action = "") => `<div class="pp-head"><div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ""}</div>${action}</div>`;
  const STATUS = { live: ["Live", "s-live"], review: ["In review", "s-review"], draft: ["Draft", "s-draft"], ended: ["Ended", "s-ended"], changes: ["Changes asked", "s-changes"], rejected: ["Not approved", "s-rejected"] };

  // ---------- Overview ----------
  // Sample: redemptions per day for the live offer, last 14 days (derby on day 9)
  const DAYS = [18, 22, 19, 25, 31, 44, 38, 27, 61, 49, 30, 26, 35, 40];
  function overview() {
    const live = st.offers.find(o => o.status === "live") || st.offers[0];
    const redeemedHere = Object.values(st.codes).filter(v => v === "used").length;
    $("#pp-main").innerHTML = head("Overview", "Last 14 days · sample data", `<button class="btn btn-primary" data-go="check">Check a code</button>`) + `
      <div class="pp-kpis">
        <div><small>Offer views</small><b>${fmt(live.views)}</b><em>+12% vs last 2 weeks</em></div>
        <div><small>Challenge tries</small><b>${fmt(live.attempts)}</b><em>${Math.round(live.attempts / live.views * 100)}% of viewers</em></div>
        <div><small>Unlocked</small><b>${fmt(live.unlocks)}</b><em>passed the challenge</em></div>
        <div><small>Redeemed</small><b>${fmt(live.redeemed + redeemedHere)}</b><em>came to your counter</em></div>
      </div>
      <div class="pp-grid2">
        <section class="pp-card">
          <div class="pp-card-head"><h3>Redemptions per day</h3><button class="link-btn" id="tbl-toggle">Show as table</button></div>
          <p class="pp-card-sub">${esc(live.title)} · last 14 days</p>
          <div id="chart"></div>
        </section>
        <section class="pp-card">
          <h3>From view to visit</h3>
          <p class="pp-card-sub">${esc(live.title)}</p>
          <ol class="pp-funnel">
            ${[["Saw the offer", live.views], ["Tried the challenge", live.attempts], ["Unlocked it", live.unlocks], ["Redeemed at your counter", live.redeemed + redeemedHere]].map(([l, v]) =>
              `<li><span>${l}</span><i><em style="width:${Math.max(2, v / live.views * 100)}%"></em></i><b>${fmt(v)}</b></li>`).join("")}
          </ol>
        </section>
      </div>
      <section class="pp-card">
        <div class="pp-card-head"><h3>Your offers</h3><button class="link-btn" data-go="offers">Manage →</button></div>
        <ul class="pp-offer-mini">${st.offers.map(o => `<li><span class="pp-status ${STATUS[o.status][1]}">${STATUS[o.status][0]}</span><b>${esc(o.title)}</b><small>${o.status === "live" ? fmt(o.redeemed) + " redeemed" : o.status === "review" ? "Mashabiki team is reviewing" : o.status === "changes" ? "The team asked for changes" : o.status === "rejected" ? "Not approved" : o.status === "draft" ? "Not sent yet" : fmt(o.redeemed) + " redeemed in total"}</small></li>`).join("")}</ul>
      </section>`;
    drawChart();
    let asTable = false;
    $("#tbl-toggle").addEventListener("click", e => { asTable = !asTable; e.target.textContent = asTable ? "Show as chart" : "Show as table"; asTable ? drawTable() : drawChart(); });
  }
  const dayLabel = i => { const d = new Date(); d.setDate(d.getDate() - (13 - i)); return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }); };
  function drawChart() {
    const W = 560, H = 220, L = 34, B = 26, T = 18, max = 70, bw = Math.min(24, (W - L) / DAYS.length - 10);
    const x = i => L + (i + .5) * (W - L) / DAYS.length, y = v => T + (H - T - B) * (1 - v / max);
    const peak = DAYS.indexOf(Math.max(...DAYS));
    const grid = [0, 20, 40, 60].map(v => `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="g"/><text x="${L - 8}" y="${y(v) + 4}" class="tick" text-anchor="end">${v}</text>`).join("");
    const bars = DAYS.map((v, i) => {
      const h = y(0) - y(v), x0 = x(i) - bw / 2;
      return `<g class="bar" data-i="${i}"><rect class="hit" x="${x(i) - (W - L) / DAYS.length / 2}" y="${T}" width="${(W - L) / DAYS.length}" height="${H - T - B}" fill="transparent"/>
        <path d="M${x0},${y(0)} V${y(v) + 4} Q${x0},${y(v)} ${x0 + 4},${y(v)} H${x0 + bw - 4} Q${x0 + bw},${y(v)} ${x0 + bw},${y(v) + 4} V${y(0)} Z" class="m"/></g>`;
    }).join("");
    const lbl = [0, 7, 13].map(i => `<text x="${x(i)}" y="${H - 6}" class="tick" text-anchor="middle">${dayLabel(i)}</text>`).join("");
    $("#chart").innerHTML = `<div class="pp-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Redemptions per day, last 14 days. Peak ${DAYS[peak]} on derby day, ${dayLabel(peak)}.">
        ${grid}${bars}${lbl}
        <text x="${x(peak)}" y="${y(DAYS[peak]) - 8}" class="vlab" text-anchor="middle">${DAYS[peak]} · derby</text>
      </svg><div class="pp-tip" id="pp-tip" hidden></div></div>`;
    const tip = $("#pp-tip"), box = $(".pp-chart");
    $$(".bar", box).forEach(g => {
      g.addEventListener("pointerenter", () => {
        const i = +g.dataset.i; g.classList.add("hover");
        tip.innerHTML = `<b>${DAYS[i]}</b> redeemed<small>${dayLabel(i)}${i === peak ? " · derby day" : ""}</small>`; tip.hidden = false;
        const r = g.querySelector(".m").getBoundingClientRect(), br = box.getBoundingClientRect();
        tip.style.left = Math.min(br.width - 110, Math.max(0, r.left - br.left + r.width / 2 - 55)) + "px"; tip.style.top = Math.max(0, r.top - br.top - 52) + "px";
      });
      g.addEventListener("pointerleave", () => { g.classList.remove("hover"); tip.hidden = true; });
    });
  }
  function drawTable() {
    $("#chart").innerHTML = `<table class="pp-table"><thead><tr><th>Day</th><th>Redeemed</th></tr></thead><tbody>${DAYS.map((v, i) => `<tr><td>${dayLabel(i)}</td><td>${v}</td></tr>`).join("")}</tbody></table>`;
  }

  // ---------- Offers ----------
  function offers() {
    $("#pp-main").innerHTML = head("Offers", "Fans unlock your offer by beating a short challenge. Every new offer is reviewed by the Mashabiki team before it goes out.", `<button class="btn btn-primary" id="new-offer">+ New offer</button>`) + `
      <div id="offer-form-slot"></div>
      <div class="pp-offers">${st.offers.map(o => `
        <article class="pp-offer">
          <div class="pp-offer-top"><span class="pp-status ${STATUS[o.status][1]}">${STATUS[o.status][0]}</span><small>${esc(o.cat)}</small></div>
          <h3>${esc(o.title)}</h3>
          <dl><div><dt>Fan level to enter</dt><dd>${fmt(o.level)} FC</dd></div><div><dt>Spots / week</dt><dd>${o.spots}</dd></div><div><dt>Challenge</dt><dd>${esc(o.challenge)}</dd></div></dl>
          ${o.status === "live" ? `<p class="pp-pushed">📣 Pushed to fans in ${esc(o.pushed)}</p><div class="pp-offer-stats"><span><b>${fmt(o.unlocks)}</b>unlocked</span><span><b>${fmt(o.redeemed)}</b>redeemed</span></div><button class="btn btn-small btn-ghost" data-pause="${o.id}">Pause offer</button>` : ""}
          ${o.status === "review" ? `<div class="pp-review"><span>⏳ The Mashabiki team checks it within 24 hours, then pushes it to fans.</span><a class="link-btn" href="admin.html#queue" target="_blank" rel="noopener">Demo: open the team console →</a></div>` : ""}
          ${o.note && (o.status === "changes" || o.status === "rejected" || o.status === "draft") ? `<p class="pp-admin-note${o.status === "rejected" ? " rej" : ""}"><b>Mashabiki team:</b> ${esc(o.note)}</p>` : ""}
          ${o.status === "draft" || o.status === "changes" ? `<button class="btn btn-small btn-primary" data-submit="${o.id}">${o.status === "changes" ? "Fix and resend" : "Send for review"}</button>` : ""}
          ${o.status === "ended" ? `<div class="pp-offer-stats"><span><b>${fmt(o.redeemed)}</b>redeemed</span></div><button class="btn btn-small btn-ghost" data-rerun="${o.id}">Run it again</button>` : ""}
        </article>`).join("")}</div>`;
    $("#new-offer").addEventListener("click", offerForm);
  }
  function offerForm() {
    $("#offer-form-slot").innerHTML = `<form class="pp-card pp-form" id="offer-form">
        <h3>New offer</h3>
        <label>What do fans get?<input id="of-title" maxlength="60" required placeholder="e.g. 2-for-1 grill plates on matchday" /></label>
        <div class="pp-form-row">
          <label>Fan level to enter<select id="of-level"><option value="1000">1,000 FC · any fan</option><option value="3000">3,000 FC</option><option value="6000" selected>6,000 FC</option><option value="12000">12,000 FC · top fans</option></select></label>
          <label>Spots per week<input id="of-spots" type="number" min="1" max="500" value="20" /></label>
        </div>
        <fieldset><legend>Challenge fans must beat</legend>
          <label class="pp-radio"><input type="radio" name="of-ch" value="Football quiz" checked /> Football quiz <small>Our standard 3 questions</small></label>
          <label class="pp-radio"><input type="radio" name="of-ch" value="Your brand quiz" /> Your brand quiz <small>Add 3 questions about your place</small></label>
        </fieldset>
        <div class="pp-brandq" id="brandq" hidden>
          ${[1, 2, 3].map(n => `<input placeholder="Question ${n}, e.g. Which day is our derby special?" maxlength="90" />`).join("")}
        </div>
        <p class="pp-note">✋ Skill only. Fans win by answering, never by luck. No draws, no random prizes.</p>
        <div class="pp-form-actions"><button type="button" class="btn btn-ghost" id="of-draft">Save draft</button><button class="btn btn-primary">Send for review</button></div>
      </form>`;
    $$('input[name="of-ch"]').forEach(r => r.addEventListener("change", () => { $("#brandq").hidden = $('input[name="of-ch"]:checked').value !== "Your brand quiz"; }));
    const make = status => {
      const title = $("#of-title").value.trim();
      if (!title) { $("#of-title").focus(); return; }
      st.offers.unshift({ id: "k" + Date.now(), title, cat: "Food & drink", level: +$("#of-level").value, spots: +$("#of-spots").value || 20,
        challenge: $('input[name="of-ch"]:checked').value, questions: $$("#brandq input").map(i => i.value.trim()), status, sent: "Today, " + new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }), views: 0, attempts: 0, unlocks: 0, redeemed: 0 });
      save(); offers();
      toast(status === "review" ? "📨 Sent to the Mashabiki team for review" : "Draft saved");
    };
    $("#offer-form").addEventListener("submit", e => { e.preventDefault(); make("review"); });
    $("#of-draft").addEventListener("click", () => make("draft"));
    $("#of-title").focus();
  }
  $("#pp-main").addEventListener("click", e => {
    const t = e.target.closest("[data-approve],[data-submit],[data-pause],[data-rerun]"); if (!t) return;
    const id = t.dataset.approve || t.dataset.submit || t.dataset.pause || t.dataset.rerun, o = st.offers.find(x => x.id === id);
    if (t.dataset.approve) { o.status = "live"; o.pushed = "Arusha + Dar es Salaam"; o.views = 1240; o.attempts = 150; o.unlocks = 88; toast("✅ Approved. Pushed to fans in Arusha + Dar es Salaam"); }
    if (t.dataset.submit || t.dataset.rerun) { o.status = "review"; o.note = ""; toast("📨 Sent to the Mashabiki team for review"); }
    if (t.dataset.pause) { o.status = "draft"; toast("Offer paused. Fans no longer see it."); }
    save(); offers();
  });

  // ---------- Check a code ----------
  function fanVouchers() {
    try { return (JSON.parse(localStorage.getItem(FAN_KEY) || "{}").vouchers) || {}; } catch { return {}; }
  }
  function check() {
    const recent = st.log.slice(0, 6);
    $("#pp-main").innerHTML = head("Check a code", "A fan shows you their voucher. Type it in to check it and mark it used.") + `
      <form class="pp-card pp-check" id="check-form">
        <label for="code-in">Voucher code</label>
        <div class="pp-check-row"><input id="code-in" autocomplete="off" autocapitalize="characters" placeholder="SHB-XXXX-00" maxlength="12" /><button class="btn btn-primary btn-xl">Check</button></div>
        <div id="check-result" aria-live="polite"></div>
        <p class="pp-note">Demo codes: <button type="button" class="link-btn" data-try="SHB-K9TZ-41">SHB-K9TZ-41</button> · <button type="button" class="link-btn" data-try="SHB-PL2M-63">SHB-PL2M-63</button>. Codes a fan won for this offer in this browser work too.</p>
      </form>
      <section class="pp-card"><h3>Checked today</h3>
        <ul class="pp-log">${recent.map(r => `<li><span class="pp-status ${r.ok ? "s-live" : "s-ended"}">${r.ok ? "Redeemed" : "Rejected"}</span><b>${esc(r.code)}</b><small>${esc(r.note)} · ${esc(r.time)}</small></li>`).join("") || `<li class="pp-empty">Nothing yet today.</li>`}</ul>
      </section>`;
    const form = $("#check-form");
    form.addEventListener("click", e => { const t = e.target.closest("[data-try]"); if (t) { $("#code-in").value = t.dataset.try; form.requestSubmit(); } });
    form.addEventListener("submit", e => {
      e.preventDefault();
      const code = $("#code-in").value.trim().toUpperCase(), out = $("#check-result");
      if (!/^SHB-[A-Z0-9]{4}-\d{2}$/.test(code)) { out.innerHTML = `<div class="pp-res bad"><b>Not a Mashabiki code</b><span>Codes look like SHB-XXXX-00.</span></div>`; return; }
      const fan = fanVouchers(), fanOffer = Object.keys(fan).find(k => fan[k] === code);
      let state = st.codes[code];
      if (!state && fanOffer === MY_OFFER) state = st.codes[code] = "unused";
      if (!state && fanOffer) { out.innerHTML = `<div class="pp-res bad"><b>Another partner's code</b><span>This voucher is for a different business. Ask the fan to show the right one.</span></div>`; return; }
      if (!state) { out.innerHTML = `<div class="pp-res bad"><b>Code not found</b><span>Check the letters, or ask the fan to refresh their voucher.</span></div>`; return; }
      if (state === "used") { out.innerHTML = `<div class="pp-res warn"><b>Already used</b><span>This voucher was redeemed before. Don't serve it again.</span></div>`; log(code, false, "Already used"); return; }
      out.innerHTML = `<div class="pp-res ok"><b>✓ Valid: Nyama choma for two</b><span>Unlocked by a fan who beat the challenge. Serve the offer, then mark it used.</span><button class="btn btn-primary" id="mark-used">Mark as used</button></div>`;
      $("#mark-used").addEventListener("click", () => { st.codes[code] = "used"; log(code, true, "Nyama choma for two"); save(); check(); toast(`✅ <b>${code}</b> redeemed. ${tzs(PAYOUT_PER_REDEMPTION)} added to your next payout`); });
    });
    $("#code-in").focus();
  }
  const log = (code, ok, note) => { st.log.unshift({ code, ok, note, time: new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) }); st.log = st.log.slice(0, 30); save(); };

  // ---------- Fans ----------
  function fans() {
    const cities = [["Arusha", 46], ["Dar es Salaam", 31], ["Moshi", 12], ["Mwanza", 7], ["Other", 4]];
    const clubs = [["Young Africans SC", "#0a7d38"], ["Simba SC", "#c8102e"], ["Taifa Stars", "#1e5aa8"], ["Azam FC", "#0b4ea2"]];
    $("#pp-main").innerHTML = head("Fans", "Who follows you and who comes in · sample data") + `
      <div class="pp-kpis">
        <div><small>Followers</small><b>2,380</b><em>+214 this month</em></div>
        <div><small>Repeat visitors</small><b>38%</b><em>redeemed 2+ times</em></div>
        <div><small>Avg. fan level</small><b>Super fan</b><em>most have 2,000+ pts</em></div>
      </div>
      <div class="pp-grid2">
        <section class="pp-card"><h3>Where your fans live</h3><p class="pp-card-sub">Share of people who redeemed, %</p>
          <ul class="pp-hbars">${cities.map(([c, v]) => `<li><span>${c}</span><i><em style="width:${v / 46 * 100}%"></em></i><b>${v}%</b></li>`).join("")}</ul></section>
        <section class="pp-card"><h3>Clubs your fans back</h3><p class="pp-card-sub">Great for derby-day offers</p>
          <ul class="pp-clubs">${clubs.map(([n, c], i) => `<li><span class="pp-dot" style="background:${c}"></span>${n}<b>#${i + 1}</b></li>`).join("")}</ul>
          <p class="pp-note">We only show groups, never a fan's name or number.</p></section>
      </div>`;
  }

  // ---------- Payouts ----------
  function payouts() {
    const pending = Object.values(st.codes).filter(v => v === "used").length * PAYOUT_PER_REDEMPTION;
    const rows = [["4 Dec 2026", 96, 576000], ["27 Nov 2026", 81, 486000], ["20 Nov 2026", 112, 672000], ["13 Nov 2026", 64, 384000]];
    $("#pp-main").innerHTML = head("Payouts", "Paid every Friday to your mobile money · sample data") + `
      <div class="pp-kpis">
        <div class="pp-hero-kpi"><small>Next payout · Friday</small><b>${tzs(1716000 + pending)}</b><em>to M-Pesa ••• 456</em></div>
        <div><small>Per redeemed voucher</small><b>${tzs(PAYOUT_PER_REDEMPTION)}</b><em>agreed in your partner terms</em></div>
        <div><small>Paid so far</small><b>${tzs(4118000)}</b><em>since you joined</em></div>
      </div>
      <section class="pp-card"><h3>Past payouts</h3>
        <table class="pp-table"><thead><tr><th>Date</th><th>Vouchers</th><th>Amount</th><th>Status</th></tr></thead>
        <tbody>${rows.map(([d, n, a]) => `<tr><td>${d}</td><td>${n}</td><td>${tzs(a)}</td><td><span class="pp-status s-live">Paid</span></td></tr>`).join("")}</tbody></table>
        <p class="pp-note">Payouts are sent through our licensed payment partner. You get an SMS for each one.</p>
      </section>`;
  }

  // ---------- Settings ----------
  function settings() {
    $("#pp-main").innerHTML = head("Settings", "Your business on Mashabiki") + `
      <div class="pp-grid2">
        <section class="pp-card pp-form"><h3>Business profile</h3>
          <label>Name<input value="Kilimanjaro Grill" /></label>
          <label>Type<input value="Restaurant" /></label>
          <label>City<input value="Arusha" /></label>
          <label>Address<input value="Sokoine Road, near the clock tower" /></label>
          <button class="btn btn-primary" type="button" id="save-profile">Save</button>
          <p class="pp-note">Changes to your name or logo are checked by our team before fans see them.</p>
        </section>
        <section class="pp-card"><h3>Your team</h3><p class="pp-card-sub">Staff who can check codes at the counter</p>
          <ul class="pp-team"><li><span class="pp-biz-av">AM</span><b>Amina M.</b><small>Owner · all access</small></li><li><span class="pp-biz-av">JK</span><b>Joseph K.</b><small>Counter · check codes only</small></li></ul>
          <button class="btn btn-ghost btn-small" type="button" id="add-staff">+ Add staff</button>
          <h3 class="pp-mt">Payout account</h3><p class="pp-card-sub">M-Pesa ••• 456 · verified</p>
        </section>
      </div>`;
    $("#save-profile").addEventListener("click", () => toast("Saved. Name changes go to review."));
    $("#add-staff").addEventListener("click", () => toast("Staff get an SMS invite with a counter-only login (demo)"));
  }

  showApp(!!st.signedIn);
})();
