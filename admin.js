/* =========================================================
   Mashabiki Team Console (admin sketch)
   The Mashabiki team vets partner businesses, reviews their
   offers, pushes approved offers to fans and approves payouts.
   Demo only: shares this browser's storage with the partner
   portal (portal.html) and the fan site (index.html).
   ========================================================= */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = n => Number(n).toLocaleString("en-US");
  const tzs = n => "TZS " + fmt(n);
  const toast = html => { const el = document.createElement("div"); el.className = "toast"; el.innerHTML = html; $("#toasts").appendChild(el); setTimeout(() => el.remove(), 3400); };
  const now = () => new Date().toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch { return d; } };

  const ADMIN_KEY = "mashabiki_admin_v1", PORTAL_KEY = "mashabiki_portal_v1", REQ_KEY = "mashabiki_requests_v1";
  const ME = "Neema M.";
  const REGIONS = ["Dar es Salaam", "Arusha", "Mwanza", "Dodoma", "Zanzibar", "Mbeya"];
  const AUDIENCES = ["All fans in these regions", "Fans who follow this partner", "Yanga & Simba fans", "Super fans and up (2,000+ pts)"];
  // Words that make an offer sound like gambling. Mashabiki is skill-only.
  const LUCK = /\b(draw|raffle|lucky|luck|bet|betting|jackpot|random|chance|lottery|bahati)\b/i;
  const PER_REDEMPTION = 6000;

  // Kilimanjaro Grill's offers live in the partner portal's storage (same seed as portal.js)
  const portalSeed = () => ({ signedIn: false, codes: { "SHB-K9TZ-41": "unused", "SHB-7QWE-18": "unused", "SHB-PL2M-63": "used" }, log: [], offers: [
    { id: "o2", title: "Nyama choma for two", cat: "Food & drink", level: 6000, spots: 12, challenge: "Football quiz", status: "live", views: 18420, attempts: 2210, unlocks: 1290, redeemed: 412, pushed: "Arusha + Dar es Salaam" },
    { id: "k2", title: "Free soda with any grill plate on derby day", cat: "Food & drink", level: 1000, spots: 40, challenge: "Your brand quiz", questions: ["Which day is our derby special?", "What do we grill over?", "Which street are we on?"], status: "review", views: 0, attempts: 0, unlocks: 0, redeemed: 0, sent: "Yesterday, 18:40" },
    { id: "k3", title: "Kids eat free on Sundays", cat: "Food & drink", level: 2000, spots: 20, challenge: "Football quiz", status: "ended", views: 9100, attempts: 1040, unlocks: 610, redeemed: 188 },
  ] });
  const adminSeed = () => ({
    signedIn: false,
    others: [
      { id: "x1", partner: "Coco Beach Lodge", city: "Zanzibar", title: "Weekend for two: win it in our lucky draw", cat: "Hotel or stay", level: 12000, spots: 1, challenge: "Football quiz", status: "review", sent: "Today, 08:15" },
      { id: "x2", partner: "Kariakoo Kicks", city: "Dar es Salaam", title: "20% off any pair of boots", cat: "Sports shop", level: 3000, spots: 50, challenge: "Your brand quiz", questions: ["Which market are we next to?", "What size boots do we stock up to?", ""], status: "review", sent: "Today, 09:02" },
      { id: "x3", partner: "Mwanza Fit Gym", city: "Mwanza", title: "Free one-week gym pass", cat: "Sports: gym", level: 1000, spots: 500, challenge: "Football quiz", status: "review", sent: "Yesterday, 21:30" },
      { id: "x4", partner: "Dar Pitch 5-a-side", city: "Dar es Salaam", title: "Free pitch hour on Tuesday nights", cat: "Sports: pitch", level: 3000, spots: 8, challenge: "Football quiz", status: "live", pushed: "Dar es Salaam", unlocks: 342, redeemed: 120 },
    ],
    requests: [
      { id: "r1", name: "Mama Ntilie Kitchen", type: "Restaurant or café", city: "Dodoma", phoneEnd: "318", at: "Today, 07:50", status: "new", checks: {} },
      { id: "r2", name: "Zanzi Sunset Tours", type: "Leisure or activity", city: "Zanzibar", phoneEnd: "904", at: "Yesterday, 16:12", status: "new", checks: { licence: true } },
    ],
    partners: [
      { name: "Kilimanjaro Grill", type: "Restaurant", city: "Arusha", since: "Sep 2026", status: "active" },
      { name: "Dar Pitch 5-a-side", type: "Sports: pitch", city: "Dar es Salaam", since: "Oct 2026", status: "active" },
      { name: "Kariakoo Kicks", type: "Sports shop", city: "Dar es Salaam", since: "Nov 2026", status: "active" },
      { name: "Coco Beach Lodge", type: "Hotel or stay", city: "Zanzibar", since: "Nov 2026", status: "active" },
      { name: "Mwanza Fit Gym", type: "Sports: gym", city: "Mwanza", since: "Dec 2026", status: "active" },
    ],
    batch: "pending",
    holds: { "Mwanza Fit Gym": true },
    log: [{ at: "Yesterday, 17:05", who: "Juma K.", what: "Approved and pushed “Free pitch hour on Tuesday nights” (Dar Pitch 5-a-side) to Dar es Salaam" }],
  });

  let A = load(ADMIN_KEY, null) || adminSeed();
  let P = load(PORTAL_KEY, null) || portalSeed();
  const saveA = () => localStorage.setItem(ADMIN_KEY, JSON.stringify(A));
  const saveP = () => localStorage.setItem(PORTAL_KEY, JSON.stringify(P));
  const refresh = () => {
    A = load(ADMIN_KEY, null) || A; P = load(PORTAL_KEY, null) || P;
    // Pull in invite requests sent from the fan site's "Request an invite" form
    const incoming = load(REQ_KEY, []);
    incoming.forEach(r => { if (!A.requests.some(x => x.id === r.id)) A.requests.unshift({ ...r, city: r.city || "—", status: "new", checks: {}, fromSite: true }); });
    saveA();
  };
  const logIt = what => { A.log.unshift({ at: now(), who: ME, what }); A.log = A.log.slice(0, 60); saveA(); };

  // One list of every partner offer, wherever it is stored
  const allOffers = () => [
    ...P.offers.map(o => ({ ...o, partner: "Kilimanjaro Grill", city: "Arusha", src: "portal" })),
    ...A.others.map(o => ({ ...o, src: "admin" })),
  ];
  const update = (o, patch) => {
    const list = o.src === "portal" ? P.offers : A.others;
    Object.assign(list.find(x => x.id === o.id), patch);
    o.src === "portal" ? saveP() : saveA();
  };
  const flagsFor = o => {
    const f = [];
    if (LUCK.test(o.title)) f.push(["bad", "Sounds like a lottery. Mashabiki is skill-only: fans must win by answering, not by luck."]);
    if (o.challenge === "Your brand quiz" && (o.questions || []).filter(q => q && q.trim()).length < 3) f.push(["warn", "Brand quiz needs 3 questions."]);
    if (o.spots > 200) f.push(["warn", `${fmt(o.spots)} spots a week is a lot for one ${o.cat.toLowerCase()}. Check they can serve them.`]);
    if (!f.length) f.push(["ok", "Skill-only, clear reward, reasonable spots."]);
    return f;
  };

  // ---------- Login ----------
  const showApp = on => { $("#pp-login").hidden = on; $("#pp-app").hidden = !on; if (on) go(location.hash.slice(1) || "queue"); };
  $("#fill-demo").addEventListener("click", () => { $("#staff-code").value = "TEAM-2027"; $("#staff-otp").value = "123456"; });
  $("#login-form").addEventListener("submit", e => {
    e.preventDefault();
    if ($("#staff-code").value.trim().toUpperCase() !== "TEAM-2027") { $("#login-err").textContent = "Unknown staff code."; return; }
    if (!/^\d{6}$/.test($("#staff-otp").value.trim())) { $("#login-err").textContent = "Enter the 6-digit code from your authenticator app."; return; }
    $("#login-err").textContent = ""; A.signedIn = true; saveA(); showApp(true);
  });
  $("#logout").addEventListener("click", () => { A.signedIn = false; saveA(); showApp(false); });

  // ---------- Nav ----------
  const PAGES = { queue, partners, live, payouts, activity };
  function go(page) {
    if (!PAGES[page]) page = "queue";
    refresh();
    $$(".pp-nav button").forEach(b => b.classList.toggle("on", b.dataset.page === page));
    history.replaceState(null, "", "#" + page);
    PAGES[page]();
    counts();
  }
  function counts() {
    const q = allOffers().filter(o => o.status === "review").length, r = A.requests.filter(x => x.status === "new").length;
    $("#n-queue").textContent = q || ""; $("#n-partners").textContent = r || "";
  }
  $(".pp-nav").addEventListener("click", e => { const b = e.target.closest("[data-page]"); if (b) { go(b.dataset.page); window.scrollTo({ top: 0, behavior: "instant" }); } });
  window.addEventListener("storage", () => { if (A.signedIn) go(location.hash.slice(1)); });
  const head = (t, s, a = "") => `<div class="pp-head"><div><h2>${t}</h2>${s ? `<p>${s}</p>` : ""}</div>${a}</div>`;

  // ---------- Review queue ----------
  function queue() {
    const items = allOffers().filter(o => o.status === "review");
    $("#pp-main").innerHTML = head("Review queue", "Partner offers waiting for a decision. Nothing reaches fans until someone on the team approves and pushes it.") +
      (items.length ? `<div class="ad-queue">${items.map(o => {
        const flags = flagsFor(o), blocked = flags.some(f => f[0] === "bad");
        return `<article class="pp-card ad-item" data-key="${o.src}:${o.id}">
          <div class="ad-item-top"><span class="pp-status s-review">In review</span><small>Sent ${esc(o.sent || "just now")}</small></div>
          <p class="ad-partner">${esc(o.partner)} · ${esc(o.city)} <i class="vf">✓ Verified</i></p>
          <h3>${esc(o.title)}</h3>
          <dl class="ad-facts"><div><dt>Fan level</dt><dd>${fmt(o.level)} FC</dd></div><div><dt>Spots / week</dt><dd>${fmt(o.spots)}</dd></div><div><dt>Challenge</dt><dd>${esc(o.challenge)}</dd></div></dl>
          ${o.challenge === "Your brand quiz" ? `<ol class="ad-qs">${[0, 1, 2].map(i => `<li>${(o.questions || [])[i] ? esc(o.questions[i]) : `<em>missing</em>`}</li>`).join("")}</ol>` : ""}
          <ul class="ad-flags">${flags.map(([k, t]) => `<li class="${k}">${k === "ok" ? "✓" : k === "warn" ? "!" : "✕"} ${esc(t)}</li>`).join("")}</ul>
          <div class="ad-actions">
            <button class="btn btn-primary btn-small" data-act="approve" ${blocked ? "disabled title=\"Fix the red flag first\"" : ""}>Approve & push…</button>
            <button class="btn btn-ghost btn-small" data-act="changes">Ask for changes</button>
            <button class="link-btn ad-reject" data-act="reject">Reject</button>
          </div>
          <div class="ad-panel" hidden></div>
        </article>`; }).join("")}</div>`
      : `<div class="pp-card ad-empty"><b>Queue is clear 🎉</b><span>New offers from partners land here.</span></div>`);
  }
  $("#pp-main").addEventListener("click", e => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const card = b.closest("[data-key]") || { dataset: { key: ":" } }, [src, id] = card.dataset.key.split(":"), o = allOffers().find(x => x.src === src && x.id === id), panel = card.querySelector ? card.querySelector(".ad-panel") : null;
    const act = b.dataset.act;
    if (act === "approve") {
      panel.hidden = false;
      panel.innerHTML = `<fieldset><legend>Push to fans in</legend><div class="ad-chips">${REGIONS.map(r => `<label><input type="checkbox" value="${r}" ${r === o.city ? "checked" : ""}/> ${r}</label>`).join("")}</div></fieldset>
        <label class="ad-field">Who sees it<select>${AUDIENCES.map(a => `<option>${a}</option>`).join("")}</select></label>
        <label class="ad-check"><input type="checkbox" class="ad-notify" checked /> Send a push notification too</label>
        <div class="ad-actions"><button class="btn btn-primary btn-small" data-act="push">Approve & push now</button><button class="link-btn" data-act="close">Cancel</button></div>`;
    }
    if (act === "changes" || act === "reject") {
      panel.hidden = false;
      const tips = act === "changes" ? (flagsFor(o).filter(f => f[0] !== "ok").map(f => f[1]).join(" ") || "") : "";
      panel.innerHTML = `<label class="ad-field">${act === "changes" ? "What should they change? (the partner sees this)" : "Reason (the partner sees this)"}<textarea rows="3" maxlength="240">${esc(tips)}</textarea></label>
        <div class="ad-actions"><button class="btn ${act === "changes" ? "btn-primary" : "btn-dark"} btn-small" data-act="${act}-send">${act === "changes" ? "Send back to partner" : "Reject offer"}</button><button class="link-btn" data-act="close">Cancel</button></div>`;
      panel.querySelector("textarea").focus();
    }
    if (act === "close") { panel.hidden = true; panel.innerHTML = ""; }
    if (act === "push") {
      const regions = $$("input[type=checkbox][value]:checked", panel).map(i => i.value);
      if (!regions.length) { toast("Pick at least one region"); return; }
      const aud = panel.querySelector("select").value, pushed = regions.join(" + ");
      update(o, { status: "live", pushed, audience: aud, note: "", views: o.views || 0, attempts: o.attempts || 0, unlocks: o.unlocks || 0, redeemed: o.redeemed || 0 });
      logIt(`Approved and pushed “${o.title}” (${o.partner}) to ${pushed} · ${aud}`);
      toast(`📣 Pushed to fans in <b>${esc(pushed)}</b>`); go("queue");
    }
    if (act === "changes-send" || act === "reject-send") {
      const note = panel.querySelector("textarea").value.trim();
      if (!note) { toast("Add a note for the partner"); return; }
      const st = act === "changes-send" ? "changes" : "rejected";
      update(o, { status: st, note });
      logIt(`${st === "changes" ? "Asked for changes on" : "Rejected"} “${o.title}” (${o.partner}): ${note}`);
      toast(st === "changes" ? "↩︎ Sent back to the partner" : "Offer rejected"); go("queue");
    }
    // Partners page
    if (act === "invite") {
      const r = A.requests.find(x => x.id === card.dataset.key.split(":")[1]);
      const code = r.name.replace(/[^A-Za-z]/g, "").slice(0, 4).toUpperCase().padEnd(4, "X") + "-" + (1000 + Math.floor(Math.random() * 9000));
      Object.assign(r, { status: "invited", code });
      A.partners.push({ name: r.name, type: r.type, city: r.city, since: "Invited " + now().split(",")[0], status: "invited" });
      logIt(`Vetted ${r.name} and sent invite code ${code}`);
      toast(`📨 Invite <b>${code}</b> sent by SMS to •••${esc(r.phoneEnd)} (demo)`); go("partners");
    }
    if (act === "decline") {
      const r = A.requests.find(x => x.id === card.dataset.key.split(":")[1]); r.status = "declined";
      logIt(`Declined partner request from ${r.name}`); toast("Request declined"); go("partners");
    }
    if (act === "suspend") {
      const p = A.partners.find(x => x.name === card.dataset.key.split(":")[1]);
      p.status = p.status === "suspended" ? "active" : "suspended";
      logIt(`${p.status === "suspended" ? "Suspended" : "Reinstated"} ${p.name}`); go("partners");
    }
    if (act === "pause") {
      update(o, { status: "draft", note: "Paused by the Mashabiki team." });
      logIt(`Paused “${o.title}” (${o.partner})`); toast("Offer paused. Fans no longer see it."); go("live");
    }
    if (act === "approve-batch") {
      A.batch = "approved"; logIt("Approved Friday payout batch"); toast("💸 Batch approved. Payouts go out Friday 10:00"); go("payouts");
    }
    if (act === "release") {
      delete A.holds[card.dataset.key.split(":")[1]]; logIt(`Released payout hold on ${card.dataset.key.split(":")[1]}`); go("payouts");
    }
  });
  $("#pp-main").addEventListener("change", e => {
    const c = e.target.closest("[data-check]"); if (!c) return;
    const r = A.requests.find(x => x.id === c.closest("[data-key]").dataset.key.split(":")[1]);
    r.checks[c.dataset.check] = c.checked; saveA();
    c.closest("[data-key]").querySelector("[data-act=invite]").disabled = !(r.checks.licence && r.checks.call && r.checks.visit);
  });

  // ---------- Partners ----------
  function partners() {
    const open = A.requests.filter(r => r.status === "new");
    const CHECKS = [["licence", "Business licence / TIN checked"], ["call", "Called the owner"], ["visit", "Location confirmed (visit or photos)"]];
    $("#pp-main").innerHTML = head("Partners", "Every business is checked before it gets an invite to the partner portal.") + `
      <section><h3 class="ad-sub">Invite requests ${open.length ? `<span class="nav-count">${open.length}</span>` : ""}</h3>
      ${open.length ? `<div class="ad-queue">${open.map(r => `<article class="pp-card ad-item" data-key="req:${r.id}">
          <div class="ad-item-top"><span class="pp-status s-review">New</span><small>${esc(r.at)}${r.fromSite ? " · from the fan site" : ""}</small></div>
          <h3>${esc(r.name)}</h3><p class="ad-partner">${esc(r.type)} · ${esc(r.city)} · phone •••${esc(r.phoneEnd)}</p>
          <ul class="ad-vet">${CHECKS.map(([k, l]) => `<li><label><input type="checkbox" data-check="${k}" ${r.checks[k] ? "checked" : ""}/> ${l}</label></li>`).join("")}</ul>
          <div class="ad-actions"><button class="btn btn-primary btn-small" data-act="invite" ${CHECKS.every(([k]) => r.checks[k]) ? "" : "disabled"}>Send invite</button><button class="link-btn ad-reject" data-act="decline">Decline</button></div>
        </article>`).join("")}</div>` : `<div class="pp-card ad-empty"><b>No new requests</b><span>Requests from the fan site's “Request an invite” form land here.</span></div>`}</section>
      <section class="pp-card"><h3>All partners</h3>
        <table class="pp-table"><thead><tr><th>Business</th><th class="ad-hide-m">City</th><th>Live offers</th><th>Status</th><th></th></tr></thead><tbody>
        ${A.partners.map(p => { const liveN = allOffers().filter(o => o.partner === p.name && o.status === "live").length;
          return `<tr data-key="p:${esc(p.name)}"><td><b>${esc(p.name)}</b><br><small class="ad-muted">${esc(p.type)} · ${esc(p.since)}</small></td><td class="ad-hide-m">${esc(p.city)}</td><td>${liveN}</td>
          <td><span class="pp-status ${p.status === "active" ? "s-live" : p.status === "invited" ? "s-review" : "s-ended"}">${p.status === "invited" ? "Invited" : p.status === "active" ? "Active" : "Suspended"}</span></td>
          <td>${p.status === "invited" ? "" : `<button class="link-btn" data-act="suspend">${p.status === "suspended" ? "Reinstate" : "Suspend"}</button>`}</td></tr>`; }).join("")}
        </tbody></table>
        ${A.requests.filter(r => r.status === "invited").map(r => `<p class="pp-note">📨 ${esc(r.name)}: invite code <b>${esc(r.code)}</b>, waiting for them to join.</p>`).join("")}
      </section>`;
  }

  // ---------- Live pushes ----------
  function live() {
    const items = allOffers().filter(o => o.status === "live");
    $("#pp-main").innerHTML = head("Live pushes", "Approved offers fans can see right now.") + `
      <section class="pp-card"><table class="pp-table"><thead><tr><th>Offer</th><th>Pushed to</th><th>Unlocked</th><th>Redeemed</th><th></th></tr></thead><tbody>
      ${items.map(o => `<tr data-key="${o.src}:${o.id}"><td><b>${esc(o.title)}</b><br><small class="ad-muted">${esc(o.partner)}${o.audience ? " · " + esc(o.audience) : ""}</small></td><td>${esc(o.pushed || "—")}</td><td>${fmt(o.unlocks || 0)}</td><td>${fmt(o.redeemed || 0)}</td><td><button class="link-btn" data-act="pause">Pause</button></td></tr>`).join("")
        || `<tr><td colspan="5" class="ad-muted">Nothing live.</td></tr>`}
      </tbody></table></section>`;
  }

  // ---------- Payouts ----------
  function payouts() {
    const used = Object.values(P.codes || {}).filter(v => v === "used").length;
    const rows = [["Kilimanjaro Grill", 286 + used], ["Dar Pitch 5-a-side", 41], ["Kariakoo Kicks", 63], ["Coco Beach Lodge", 4], ["Mwanza Fit Gym", 140]];
    const total = rows.filter(([n]) => !A.holds[n]).reduce((s, [, c]) => s + c * PER_REDEMPTION, 0);
    $("#pp-main").innerHTML = head("Payouts", "Friday's mobile-money batch. Check holds before approving.",
      A.batch === "approved" ? `<span class="pp-status s-live">Batch approved</span>` : `<button class="btn btn-primary" data-act="approve-batch">Approve batch · ${tzs(total)}</button>`) + `
      <section class="pp-card"><table class="pp-table"><thead><tr><th>Partner</th><th class="ad-hide-m">Redeemed</th><th>Amount</th><th>Status</th></tr></thead><tbody>
      ${rows.map(([n, c]) => `<tr data-key="hold:${esc(n)}"><td><b>${esc(n)}</b></td><td class="ad-hide-m">${fmt(c)}</td><td>${tzs(c * PER_REDEMPTION)}</td>
        <td>${A.holds[n] ? `<span class="pp-status s-review">On hold</span> <button class="link-btn" data-act="release">Release</button>` : `<span class="pp-status ${A.batch === "approved" ? "s-live" : "s-draft"}">${A.batch === "approved" ? "Approved" : "Ready"}</span>`}</td></tr>`).join("")}
      </tbody></table>
      ${A.holds["Mwanza Fit Gym"] ? `<p class="pp-note ad-alert">⚠️ Mwanza Fit Gym marked 140 codes used in one hour on Tuesday. Held until someone checks with the gym.</p>` : ""}
      <p class="pp-note">Each redeemed voucher pays the partner ${tzs(PER_REDEMPTION)}, sent through our licensed payment partner.</p></section>`;
  }

  // ---------- Activity ----------
  function activity() {
    $("#pp-main").innerHTML = head("Activity", "Every team decision is recorded.") + `
      <section class="pp-card"><ul class="pp-log">${A.log.map(l => `<li><span class="pp-biz-av">${esc(l.who.split(" ").map(w => w[0]).join(""))}</span><b>${esc(l.what)}</b><small>${esc(l.who)} · ${esc(l.at)}</small></li>`).join("")}</ul></section>`;
  }

  refresh();
  showApp(!!A.signedIn);
})();
