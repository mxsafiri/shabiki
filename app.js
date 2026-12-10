/* =========================================================
   Shabiki: interactive landing page (demo, no backend)
   State lives in localStorage so fans keep their binder.
   ========================================================= */
(() => {
  "use strict";

  // ---------- Data ----------
  // Team and player names are fictional placeholders for the demo.
  const TEAMS = [
    { id: "lions",   name: "Dar Lions",      city: "Dar es Salaam", c1: "#c8102e", c2: "#ff7b7b", crest: "🦁", members: 48210 },
    { id: "stars",   name: "Kariakoo Stars", city: "Dar es Salaam", c1: "#0b7a3b", c2: "#ffd23f", crest: "⭐", members: 51930 },
    { id: "waves",   name: "Zanzibar Waves", city: "Zanzibar",      c1: "#0057b8", c2: "#5fd3ff", crest: "🌊", members: 19840 },
    { id: "eagles",  name: "Arusha Eagles",  city: "Arusha",        c1: "#5b2a86", c2: "#c48bff", crest: "🦅", members: 15320 },
    { id: "rockets", name: "Mwanza Rockets", city: "Mwanza",        c1: "#d85300", c2: "#ffb35c", crest: "🚀", members: 12760 },
  ];
  const teamById = Object.fromEntries(TEAMS.map(t => [t.id, t]));

  const SKIN = ["#5a3825", "#6b4430", "#7a4e33", "#4a2e1f", "#8a5a3c"];
  const PLAYERS = [
    { id: "p1",  name: "Baraka Mwinyi",   team: "lions",   pos: "FWD", num: 9,  fact: "Scored in 7 straight derbies." },
    { id: "p2",  name: "Juma Kassim",     team: "lions",   pos: "MID", num: 8,  fact: "Most assists of the season." },
    { id: "p3",  name: "Hamisi Selemani", team: "lions",   pos: "GK",  num: 1,  fact: "14 clean sheets and counting." },
    { id: "p4",  name: "Neema Odhiambo",  team: "stars",   pos: "FWD", num: 11, fact: "Fastest hat-trick in league history." },
    { id: "p5",  name: "Saidi Mrisho",    team: "stars",   pos: "DEF", num: 4,  fact: "Has never been sent off." },
    { id: "p6",  name: "Rashidi Ally",    team: "stars",   pos: "MID", num: 10, fact: "Free-kick specialist." },
    { id: "p7",  name: "Faraji Bakari",   team: "waves",   pos: "FWD", num: 7,  fact: "Grew up playing beach football." },
    { id: "p8",  name: "Zawadi Nassor",   team: "waves",   pos: "MID", num: 6,  fact: "Ran 13km in a single match." },
    { id: "p9",  name: "Emmanuel Lyimo",  team: "eagles",  pos: "DEF", num: 5,  fact: "Captain at just 21 years old." },
    { id: "p10", name: "Kelvin Massawe",  team: "eagles",  pos: "FWD", num: 19, fact: "Scored from his own half." },
    { id: "p11", name: "Daudi Magesa",    team: "rockets", pos: "GK",  num: 30, fact: "Saved 5 penalties this season." },
    { id: "p12", name: "Issa Mwakyusa",   team: "rockets", pos: "MID", num: 14, fact: "Fan vote: Player of the Month." },
  ].map((p, i) => ({ ...p, skin: SKIN[i % SKIN.length], hair: i % 3 }));
  const playerById = Object.fromEntries(PLAYERS.map(p => [p.id, p]));

  const RARITIES = ["common", "rare", "epic", "legendary"];
  const RARITY = {
    common:    { label: "Common",    mint: 10000, value: 300,   entries: 1,  stat: [45, 70] },
    rare:      { label: "Rare",      mint: 2000,  value: 1500,  entries: 3,  stat: [60, 82] },
    epic:      { label: "Epic",      mint: 500,   value: 6000,  entries: 8,  stat: [72, 90] },
    legendary: { label: "Legendary", mint: 100,   value: 40000, entries: 25, stat: [85, 99] },
  };
  const RARITY_COLOR = { common: "#9aa4ad", rare: "#2f8cff", epic: "#a24bff", legendary: "#ffb800" };

  const PACKS = [
    { id: "free",    name: "Daily Free", price: 0,    cards: 1, odds: [80, 17, 3, 0],  bg: "linear-gradient(160deg,#3ddc97,#1f6b5c)", badge: "Once a day" },
    { id: "starter", name: "Starter",    price: 500,  cards: 2, odds: [70, 24, 5, 1],  bg: "linear-gradient(160deg,#5fd3ff,#0057b8)" },
    { id: "pro",     name: "Pro",        price: 2000, cards: 3, odds: [50, 35, 12, 3], bg: "linear-gradient(160deg,#c48bff,#5b2a86)", badge: "Most popular" },
    { id: "legend",  name: "Legend",     price: 5000, cards: 5, odds: [30, 40, 22, 8], bg: "linear-gradient(160deg,#ffd23f,#d85300)", badge: "Epic+ guaranteed", guarantee: "epic" },
  ];

  const REWARDS = [
    { id: "tickets", title: "2× Matchday Tickets", brand: "Partner · Stadium Pass", emoji: "🎟️", bg: "#c9f5df",
      req: "Own 5 artifacts", check: s => [s.cards.length, 5] },
    { id: "jersey", title: "Official Home Jersey", brand: "Partner · Kit Supplier", emoji: "👕", bg: "#ffd6ec",
      req: "Own 3 Rare or better", check: s => [s.cards.filter(c => c.rarity !== "common").length, 3] },
    { id: "data", title: "10GB Data Bundle", brand: "Partner · Mobile Network", emoji: "📶", bg: "#cfe8ff",
      req: "Collect 3 cards from one club", check: s => {
        const counts = {}; s.cards.forEach(c => { const t = playerById[c.pid].team; counts[t] = (counts[t] || 0) + 1; });
        return [Math.max(0, ...Object.values(counts)), 3];
      } },
    { id: "hotel", title: "Zanzibar Hotel Weekend", brand: "Partner · Beach Resort", emoji: "🏝️", bg: "#ffe07a",
      req: "Own 1 Legendary artifact", check: s => [s.cards.filter(c => c.rarity === "legendary").length, 1] },
  ];

  const FANS = [
    { name: "Neema K.",   handle: "neema_fc",     pts: 4820, badge: "Collector",   color: "#ffd6ec" },
    { name: "Baraka M.",  handle: "barakaboy",    pts: 4310, badge: "Quiz master", color: "#c9f5df" },
    { name: "Asha J.",    handle: "asha.j",       pts: 3975, badge: "Trader",      color: "#ffe07a" },
    { name: "Tumaini O.", handle: "tumaini",      pts: 3120, badge: "Club captain", color: "#cfe8ff" },
    { name: "Juma S.",    handle: "juma_10",      pts: 2680, badge: "Collector",   color: "#ffd0b0" },
    { name: "Rehema A.",  handle: "rehema",       pts: 2240, badge: "Quiz master", color: "#e2c6ff" },
    { name: "Omari H.",   handle: "omari_ultra",  pts: 1790, badge: "Trader",      color: "#c9f5df" },
    { name: "Grace L.",   handle: "gracel",       pts: 1350, badge: "Chatterbox",  color: "#ffd6ec" },
    { name: "Hassan R.",  handle: "hassan_r",     pts: 980,  badge: "Collector",   color: "#ffe07a" },
    { name: "Mary W.",    handle: "marywanjiru",  pts: 640,  badge: "Rookie",      color: "#cfe8ff" },
    { name: "Peter N.",   handle: "pnyerere",     pts: 410,  badge: "Rookie",      color: "#ffd0b0" },
  ];

  const QUIZ = [
    { q: "How many players does each team have on the pitch at kick-off?", a: ["9", "10", "11", "12"], c: 2 },
    { q: "What is it called when a player scores three goals in one match?", a: ["Hat-trick", "Treble", "Triple tap", "Brace"], c: 0 },
    { q: "Which country hosted the 2010 FIFA World Cup?", a: ["Nigeria", "South Africa", "Egypt", "Morocco"], c: 1 },
    { q: "How long is a standard professional football match (without stoppage time)?", a: ["80 min", "90 min", "100 min", "120 min"], c: 1 },
    { q: "What is the nickname of Tanzania's national football team?", a: ["Harambee Stars", "Taifa Stars", "Super Eagles", "Black Stars"], c: 1 },
    { q: "Which colour card means a player is sent off?", a: ["Yellow", "Green", "Red", "Blue"], c: 2 },
    { q: "Which country won the AFCON played in early 2024?", a: ["Nigeria", "Senegal", "Ivory Coast", "Egypt"], c: 2 },
    { q: "What does VAR stand for?", a: ["Video Assistant Referee", "Virtual Action Replay", "Verified Assist Rule", "Video Angle Review"], c: 0 },
    { q: "From how many yards is a penalty kick taken?", a: ["10", "11", "12", "18"], c: 2 },
    { q: "Two goals by one player in a single match is called a…", a: ["Double", "Brace", "Pair", "Twin"], c: 1 },
  ];

  const WORDS = [
    { w: "OFFSIDE",   hint: "The rule every fan argues about" },
    { w: "STRIKER",   hint: "The one who should be scoring" },
    { w: "DERBY",     hint: "A match between local rivals" },
    { w: "PENALTY",   hint: "Twelve yards, one shot" },
    { w: "CAPTAIN",   hint: "Wears the armband" },
    { w: "STADIUM",   hint: "Where 60,000 fans sing" },
    { w: "TROPHY",    hint: "What every season is for" },
    { w: "KEEPER",    hint: "Last line of defence" },
  ];

  const MEMORY_ICONS = ["⚽", "🏆", "🧤", "👟", "🥅", "🎽", "📣", "⭐"];

  const THREADS = [
    { title: "Derby day predictions: who takes it this weekend? 👀", club: "Dar Lions", by: "neema_fc", replies: 342, votes: 1204, time: "2h" },
    { title: "Rank the best kits of the season (be honest 😂)", club: "Kariakoo Stars", by: "juma_10", replies: 188, votes: 876, time: "5h" },
    { title: "I pulled a LEGENDARY on my first 500 TZS pack!!", club: "General", by: "asha.j", replies: 97, votes: 655, time: "8h" },
    { title: "Who is most likely to win Player of the Month?", club: "Arusha Eagles", by: "tumaini", replies: 64, votes: 410, time: "1d" },
    { title: "Away day convoy to Mwanza: who's in? 🚌", club: "Mwanza Rockets", by: "omari_ultra", replies: 51, votes: 288, time: "1d" },
  ];

  const CHAT_LINES = [
    ["neema_fc", "Who's watching tonight? 🔥🔥"],
    ["barakaboy", "Just pulled an Epic from a Pro pack 😤"],
    ["asha.j", "Anyone trading a Zanzibar Waves rare? I need 1 more for the set"],
    ["juma_10", "That last-minute goal yesterday though 😭"],
    ["rehema", "Quiz today was tough, got 4/5"],
    ["tumaini", "Super fan of the week is MINE this time 👑"],
    ["omari_ultra", "Kariakoo Stars all the way ⭐⭐⭐"],
    ["grace_l", "How do I claim the jersey reward?"],
    ["hassan_r", "@grace_l own 3 rares and hit claim 👕"],
    ["marywanjiru", "Hello from Arusha 👋🦅"],
    ["pnyerere", "Ref needs glasses 😂"],
    ["neema_fc", "Pool is at 25M this week, let's goooo 💰"],
  ];

  const AVATAR_COLORS = ["#ffd6ec", "#c9f5df", "#ffe07a", "#cfe8ff", "#ffd0b0", "#e2c6ff"];

  // ---------- State ----------
  const STORE_KEY = "shabiki_v1";
  const defaultState = () => ({
    wallet: 5000, points: 0, cards: [], clubs: [], following: [], claimed: [],
    lastFree: null, votes: {}, chatPts: 0, uid: 1, waitlist: false,
  });
  let state;
  try { state = { ...defaultState(), ...JSON.parse(localStorage.getItem(STORE_KEY) || "{}") }; }
  catch { state = defaultState(); }
  const save = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch {} };

  // ---------- Helpers ----------
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const rand = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const fmt = n => n.toLocaleString("en-US");
  const tzs = n => "TZS " + fmt(n);
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const shuffle = arr => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = rand(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const today = () => new Date().toDateString();

  function toast(html) {
    const el = document.createElement("div");
    el.className = "toast"; el.innerHTML = html;
    $("#toasts").appendChild(el);
    setTimeout(() => el.remove(), 3100);
  }

  function confetti(n = 80) {
    const box = $("#confetti");
    const colors = ["#3ddc97", "#ffd23f", "#ff7a2f", "#ffd6ec", "#2f8cff", "#a24bff"];
    for (let i = 0; i < n; i++) {
      const p = document.createElement("i");
      p.style.left = Math.random() * 100 + "vw";
      p.style.background = pick(colors);
      p.style.animationDuration = 1.8 + Math.random() * 1.8 + "s";
      p.style.animationDelay = Math.random() * .4 + "s";
      p.style.borderRadius = Math.random() > .5 ? "50%" : "2px";
      box.appendChild(p);
      setTimeout(() => p.remove(), 4200);
    }
  }

  function addPoints(n, why) {
    state.points += n; save();
    renderHud(true);
    renderLeaderboard();
    if (why) toast(`<b>+${n} pts</b> · ${esc(why)}`);
  }

  function spend(amount) {
    if (state.wallet < amount) return false;
    state.wallet -= amount; save(); renderHud(); return true;
  }

  function avatar(handle, color) {
    const c = color || AVATAR_COLORS[handle.length % AVATAR_COLORS.length];
    return `<span class="avatar" style="background:${c}">${esc(handle.replace(/[^a-z]/gi, "")[0] || "?").toUpperCase()}</span>`;
  }

  // ---------- Player illustration ----------
  function playerSVG(p) {
    const t = teamById[p.team];
    const hair = [
      `<path d="M34 34 Q50 14 66 34 Q66 26 50 22 Q34 26 34 34Z" fill="#1b120c"/>`,
      `<circle cx="50" cy="26" r="13" fill="#1b120c"/><circle cx="40" cy="30" r="8" fill="#1b120c"/><circle cx="60" cy="30" r="8" fill="#1b120c"/>`,
      `<path d="M35 33 Q36 19 50 19 Q64 19 65 33 Q60 27 50 27 Q40 27 35 33Z" fill="#1b120c"/>`,
    ][p.hair];
    return `<svg viewBox="0 0 100 100" aria-hidden="true">
      <path d="M12 100 Q14 70 36 64 L64 64 Q86 70 88 100Z" fill="${t.c1}" stroke="#0e0e0e" stroke-width="2.5"/>
      <path d="M40 64 L50 76 L60 64" fill="none" stroke="#fff" stroke-width="3"/>
      <text x="50" y="94" text-anchor="middle" font-family="Bricolage Grotesque, sans-serif" font-weight="800" font-size="15" fill="#fff" stroke="#0e0e0e" stroke-width=".8">${p.num}</text>
      <rect x="43" y="52" width="14" height="14" rx="4" fill="${p.skin}" stroke="#0e0e0e" stroke-width="2"/>
      <ellipse cx="50" cy="38" rx="15" ry="17" fill="${p.skin}" stroke="#0e0e0e" stroke-width="2.5"/>
      ${hair}
      <circle cx="44" cy="40" r="1.8" fill="#0e0e0e"/><circle cx="56" cy="40" r="1.8" fill="#0e0e0e"/>
      <path d="M45 47 Q50 51 55 47" fill="none" stroke="#0e0e0e" stroke-width="2" stroke-linecap="round"/>
    </svg>`;
  }

  // ---------- Card rendering ----------
  function makeCard(pid, rarity) {
    const r = RARITY[rarity];
    const [lo, hi] = r.stat;
    return {
      uid: "c" + (state.uid++) + "-" + Date.now().toString(36),
      pid, rarity,
      serial: rand(1, r.mint),
      stats: { PAC: rand(lo, hi), SHO: rand(lo, hi), PAS: rand(lo, hi), DEF: rand(lo, hi) },
      value: Math.round(r.value * (0.8 + Math.random() * 0.6) / 50) * 50,
    };
  }

  function cardHTML(c, opts = {}) {
    const p = playerById[c.pid], t = teamById[p.team], r = RARITY[c.rarity];
    const statRows = Object.entries(c.stats).map(([k, v]) =>
      `<div class="stat"><span>${k}</span><span class="stat-bar"><i style="width:${v}%"></i></span><span>${v}</span></div>`).join("");
    return `<div class="card r-${c.rarity}${opts.mini ? " mini" : ""}" data-uid="${c.uid}" style="--team:${t.c1};--team2:${t.c2}" ${opts.noflip ? "" : 'tabindex="0" role="button" aria-label="' + esc(p.name) + ", " + r.label + ' artifact. Press to flip."'}>
      ${opts.dup ? `<span class="dup-badge">×${opts.dup}</span>` : ""}
      <div class="card-inner">
        <div class="card-face card-front">
          <div class="card-front-in">
            <div class="card-top"><span>${esc(t.name)}</span><span class="card-rarity" style="color:${RARITY_COLOR[c.rarity]}">★ ${r.label}</span></div>
            <div class="card-photo"><span class="card-num">${p.num}</span><span class="card-pos">${p.pos}</span>${playerSVG(p)}</div>
            <div class="card-name">${esc(p.name)}</div>
            <div class="card-meta"><span>${esc(t.city)}</span><span>#${String(c.serial).padStart(3, "0")}/${fmt(r.mint)}</span></div>
            <div class="card-shine"></div>
          </div>
        </div>
        <div class="card-face card-back">
          <div class="card-back-in">
            <h4>${esc(p.name)}</h4>
            <span class="bteam">${t.crest} ${esc(t.name)} · ${p.pos} · #${p.num}</span>
            ${statRows}
            <span class="card-value">≈ ${tzs(c.value)}</span>
            <p class="fact">${esc(p.fact)}</p>
            <span class="serial">SERIAL ${String(c.serial).padStart(4, "0")} / ${fmt(r.mint)}${c.staked ? " · STAKED" : ""}</span>
          </div>
        </div>
      </div>
    </div>`;
  }

  // 3D tilt + flip on any card
  function bindCardInteractions(root) {
    $$(".card[tabindex]", root).forEach(card => {
      const flip = () => card.classList.toggle("flipped");
      card.addEventListener("click", flip);
      card.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); flip(); } });
      card.addEventListener("mousemove", e => {
        const b = card.getBoundingClientRect();
        const x = (e.clientX - b.left) / b.width - .5, y = (e.clientY - b.top) / b.height - .5;
        const base = card.classList.contains("flipped") ? 180 : 0;
        card.querySelector(".card-inner").style.transform = `rotateY(${base + x * 18}deg) rotateX(${-y * 14}deg)`;
        const shine = card.querySelector(".card-shine");
        if (shine) shine.style.backgroundPosition = `${50 + x * 100}% ${50 + y * 100}%`;
      });
      card.addEventListener("mouseleave", () => { card.querySelector(".card-inner").style.transform = ""; });
    });
  }

  // ---------- HUD ----------
  function renderHud(bump) {
    $("#hud-wallet").textContent = tzs(state.wallet);
    $("#hud-points").textContent = fmt(state.points);
    if (bump) {
      const el = $(".pill-points"); el.classList.remove("bump"); void el.offsetWidth; el.classList.add("bump");
    }
  }

  // ---------- Hero ----------
  function renderHero() {
    const demo = [makeCard("p4", "legendary"), makeCard("p1", "epic"), makeCard("p7", "rare")];
    $("#hero-card-slot").innerHTML = cardHTML(demo[0], { noflip: true });
    $("#hero-fan").innerHTML = cardHTML(demo[2], { noflip: true }) + cardHTML(demo[1], { noflip: true });
  }

  function renderTicker() {
    const items = [];
    const verbs = [
      (f, p, r) => `<b>@${f}</b> pulled <span class="r" style="background:${RARITY_COLOR[r]}">${RARITY[r].label.toUpperCase()}</span> ${p}`,
      (f, p) => `<b>@${f}</b> traded for ${p}`,
      (f) => `<b>@${f}</b> claimed 2× Matchday Tickets 🎟️`,
      (f) => `<b>@${f}</b> scored 5/5 on the daily quiz 🧠`,
      (f) => `<b>@${f}</b> joined Kariakoo Stars fan club ⭐`,
      (f) => `<b>@${f}</b> won ${tzs(pick([25000, 50000, 120000]))} from the cash pool 💰`,
    ];
    for (let i = 0; i < 12; i++) {
      const f = pick(FANS).handle, p = pick(PLAYERS).name, r = pick(["rare", "epic", "legendary"]);
      items.push(`<span class="ticker-item">${pick(verbs)(f, p, r)}</span>`);
    }
    $("#ticker-track").innerHTML = items.join("") + items.join(""); // doubled for seamless loop
  }

  // ---------- Packs ----------
  function freeAvailable() { return state.lastFree !== today(); }

  function renderPacks() {
    $("#packs-grid").innerHTML = PACKS.map(pk => {
      const odds = RARITIES.map((r, i) => pk.odds[i] ? `<li><span><i style="background:${RARITY_COLOR[r]}"></i>${RARITY[r].label}</span><b>${pk.odds[i]}%</b></li>` : "").join("");
      let btn;
      if (pk.price === 0) {
        btn = freeAvailable()
          ? `<button class="btn btn-primary" data-open-pack="free">Claim free</button>`
          : `<button class="btn btn-ghost" disabled>Back tomorrow</button>`;
      } else {
        btn = `<button class="btn btn-primary" data-open-pack="${pk.id}" ${state.wallet < pk.price ? "disabled" : ""}>Rip it · ${tzs(pk.price)}</button>`;
      }
      return `<article class="pack">
        ${pk.badge ? `<span class="pack-badge">${pk.badge}</span>` : ""}
        <div class="pack-art" style="--pack-bg:${pk.bg}"><span class="pack-count">${pk.cards} card${pk.cards > 1 ? "s" : ""}</span><span>SHABIKI<br/>${pk.name.toUpperCase()}</span></div>
        <h3>${pk.name} pack</h3>
        <div class="pack-price">${pk.price ? tzs(pk.price) : "FREE"} ${pk.price ? "" : "<small>daily</small>"}</div>
        <ul class="odds">${odds}</ul>
        ${btn}
      </article>`;
    }).join("") + `<p class="hint" style="grid-column:1/-1;text-align:center;margin-top:8px">Low on demo cash? <button class="chip" id="topup">Top up TZS 5,000 (demo)</button></p>`;

    $("#topup").addEventListener("click", () => {
      state.wallet += 5000; save(); renderHud(); renderPacks();
      toast("Demo wallet topped up · <b>TZS 5,000</b>");
    });
  }

  function rollRarity(odds) {
    let n = Math.random() * 100;
    for (let i = 0; i < odds.length; i++) { if ((n -= odds[i]) < 0) return RARITIES[i]; }
    return "common";
  }

  function openPack(id) {
    const pk = PACKS.find(p => p.id === id);
    if (!pk) return;
    if (pk.price === 0) {
      if (!freeAvailable()) { toast("Your free pack is used. Come back tomorrow ⏰"); return; }
      state.lastFree = today();
    } else if (!spend(pk.price)) {
      toast("Not enough in your demo wallet. Top up below 👇"); return;
    }

    const pulled = [];
    for (let i = 0; i < pk.cards; i++) pulled.push(makeCard(pick(PLAYERS).id, rollRarity(pk.odds)));
    if (pk.guarantee && !pulled.some(c => RARITIES.indexOf(c.rarity) >= RARITIES.indexOf(pk.guarantee))) {
      pulled[pulled.length - 1] = makeCard(pick(PLAYERS).id, pk.guarantee);
    }
    pulled.sort((a, b) => RARITIES.indexOf(a.rarity) - RARITIES.indexOf(b.rarity));
    state.cards.push(...pulled); save();

    // Modal animation
    const modal = $("#pack-modal");
    $("#pack-modal-title").textContent = `Opening ${pk.name} pack…`;
    $("#pack-actions").innerHTML = "";
    $("#pack-stage").innerHTML = `<button class="sealed-pack" id="sealed" style="--pack-bg:${pk.bg}" aria-label="Tap to rip the pack"><span class="tear"></span><span>SHABIKI<br/>${pk.name.toUpperCase()}</span></button>`;
    openModal(modal);
    $("#pack-modal-title").textContent = "Tap the pack to rip it!";
    const sealed = $("#sealed");
    sealed.focus();
    let ripped = false;
    const rip = () => {
      if (ripped) return; ripped = true;
      sealed.classList.add("rip");
      setTimeout(() => revealCards(pulled), 550);
    };
    sealed.addEventListener("click", rip);
    setTimeout(rip, 2200); // auto-rip if they wait
  }

  function revealCards(cards) {
    const best = cards[cards.length - 1].rarity;
    $("#pack-modal-title").textContent = best === "legendary" ? "🚨 LEGENDARY PULL! 🚨" : best === "epic" ? "Epic pull! 🔥" : "Nice pull!";
    $("#pack-stage").innerHTML = cards.map((c, i) =>
      `<div class="reveal" style="animation-delay:${i * .25}s">${cardHTML(c)}<div class="reveal-label">${RARITY[c.rarity].label} · ≈ ${tzs(c.value)}</div></div>`).join("");
    bindCardInteractions($("#pack-stage"));
    $("#pack-actions").innerHTML = `
      <a href="#collection" class="btn btn-ghost" data-close>View my binder</a>
      <a href="#win" class="btn btn-primary" data-close>Claim rewards</a>`;
    if (best === "legendary") {
      const f = document.createElement("div"); f.className = "legend-flash"; document.body.appendChild(f);
      setTimeout(() => f.remove(), 1000);
      confetti(140);
    } else if (best === "epic") confetti(60);
    addPoints(50 * cards.length, `Opened ${cards.length} artifact${cards.length > 1 ? "s" : ""}`);
    refreshAll();
  }

  // ---------- Modal ----------
  let lastFocus = null;
  function openModal(m) { lastFocus = document.activeElement; m.classList.add("open"); m.setAttribute("aria-hidden", "false"); document.body.style.overflow = "hidden"; }
  function closeModal(m) { m.classList.remove("open"); m.setAttribute("aria-hidden", "true"); document.body.style.overflow = ""; lastFocus && lastFocus.focus && lastFocus.focus(); }
  document.addEventListener("click", e => {
    const closer = e.target.closest("[data-close]");
    if (closer) { const m = closer.closest(".modal"); if (m) closeModal(m); }
    const opener = e.target.closest("[data-open-pack]");
    if (opener && !opener.disabled) openPack(opener.dataset.openPack);
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape") $$(".modal.open").forEach(closeModal); });

  // ---------- Collection ----------
  let filter = "all";
  function renderCollection() {
    const grid = $("#collection-grid");
    const cards = state.cards
      .filter(c => filter === "all" || c.rarity === filter)
      .sort((a, b) => RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity));
    if (!state.cards.length) {
      grid.innerHTML = `<div class="empty"><h3>Your binder is empty</h3><p>Every super fan starts somewhere. Claim your free daily pack to get your first artifact.</p><button class="btn btn-primary" data-open-pack="free" ${freeAvailable() ? "" : "disabled"}>${freeAvailable() ? "Claim free pack" : "Free pack used today"}</button></div>`;
      return;
    }
    if (!cards.length) { grid.innerHTML = `<div class="empty"><p>No ${filter} artifacts yet. Keep ripping!</p></div>`; return; }
    grid.innerHTML = cards.map(c => `<div class="card-wrap">${cardHTML(c)}
      <div class="card-actions">
        <button class="btn btn-ghost" data-list="${c.uid}" ${c.staked || c.listed ? "disabled" : ""}>${c.staked ? "Staked" : c.listed ? "Listed" : "List for trade"}</button>
      </div></div>`).join("");
    bindCardInteractions(grid);
  }

  $("#rarity-filters").addEventListener("click", e => {
    const b = e.target.closest("[data-filter]"); if (!b) return;
    filter = b.dataset.filter;
    $$("#rarity-filters .chip").forEach(x => x.classList.toggle("on", x === b));
    renderCollection();
  });

  $("#collection-grid").addEventListener("click", e => {
    const b = e.target.closest("[data-list]"); if (!b) return;
    const card = state.cards.find(c => c.uid === b.dataset.list); if (!card) return;
    card.listed = true; save(); renderCollection();
    toast("Listed on the trade floor. Offers incoming… ⇄");
    setTimeout(() => {
      // Someone makes an offer for exactly this card, usually a fair or slightly better swap
      const upIdx = Math.min(3, RARITIES.indexOf(card.rarity) + (Math.random() < .35 ? 1 : 0));
      offers.unshift(makeOffer(card.rarity, RARITIES[upIdx], card.uid));
      renderTrades();
      toast(`<b>New offer</b> for your ${esc(playerById[card.pid].name)}!`);
    }, 2500);
  });

  // ---------- Trades ----------
  let offers = [];
  function makeOffer(wantRarity, giveRarity, forUid) {
    const fan = pick(FANS);
    return { id: "o" + Math.random().toString(36).slice(2, 8), fan, want: wantRarity, give: makeCard(pick(PLAYERS).id, giveRarity), forUid };
  }
  function genOffers() {
    offers = [];
    for (let i = 0; i < 4; i++) {
      const want = pick(["common", "common", "rare", "rare", "epic"]);
      const wi = RARITIES.indexOf(want);
      const give = RARITIES[Math.min(3, Math.max(0, wi + pick([0, 0, 1, -1])))];
      offers.push(makeOffer(want, give));
    }
  }
  function tradeableFor(o) {
    if (o.forUid) return state.cards.find(c => c.uid === o.forUid && !c.staked);
    // prefer a duplicate player, else any non-staked card of that rarity
    const pool = state.cards.filter(c => c.rarity === o.want && !c.staked);
    const counts = {}; state.cards.forEach(c => counts[c.pid] = (counts[c.pid] || 0) + 1);
    return pool.sort((a, b) => counts[b.pid] - counts[a.pid])[0];
  }
  function renderTrades() {
    $("#trades-list").innerHTML = offers.map(o => {
      const mine = tradeableFor(o);
      const giveP = playerById[o.give.pid];
      return `<div class="trade">
        ${cardHTML(o.give, { noflip: true })}
        <div>
          <div class="trade-user">${avatar(o.fan.handle, o.fan.color)} @${esc(o.fan.handle)}</div>
          <p>Offers <b>${esc(giveP.name)}</b> <span class="r-tag ${o.give.rarity}">${RARITY[o.give.rarity].label}</span><br/>
          for ${o.forUid ? "<b>your listed card</b>" : "any of your"} <span class="r-tag ${o.want}">${RARITY[o.want].label}</span></p>
          <button class="btn btn-small ${mine ? "btn-primary" : "btn-ghost"}" data-accept="${o.id}" ${mine ? "" : "disabled"}>${mine ? "Accept trade" : "Need a " + RARITY[o.want].label}</button>
        </div>
      </div>`;
    }).join("");
  }
  $("#trades-list").addEventListener("click", e => {
    const b = e.target.closest("[data-accept]"); if (!b) return;
    const o = offers.find(x => x.id === b.dataset.accept); if (!o) return;
    const mine = tradeableFor(o); if (!mine) return;
    state.cards = state.cards.filter(c => c.uid !== mine.uid);
    state.cards.push(o.give);
    offers = offers.filter(x => x !== o);
    save();
    addPoints(30, `Traded with @${o.fan.handle}`);
    if (RARITIES.indexOf(o.give.rarity) > RARITIES.indexOf(mine.rarity)) confetti(50);
    refreshAll();
  });
  $("#refresh-trades").addEventListener("click", () => { genOffers(); renderTrades(); });

  // ---------- Win: pool + rewards ----------
  let poolAmount = 25000000;
  function stakedEntries() { return state.cards.filter(c => c.staked).reduce((s, c) => s + RARITY[c.rarity].entries, 0); }
  function renderPool() {
    $("#pool-amount").textContent = fmt(poolAmount);
    $("#pool-entries").textContent = fmt(stakedEntries());
    const unstaked = state.cards.filter(c => !c.staked).length;
    const btn = $("#enter-pool");
    btn.disabled = unstaked === 0;
    btn.textContent = unstaked ? `Stake ${unstaked} artifact${unstaked > 1 ? "s" : ""}` : (state.cards.length ? "All artifacts staked ✓" : "Collect artifacts to enter");
  }
  $("#enter-pool").addEventListener("click", () => {
    const toStake = state.cards.filter(c => !c.staked);
    if (!toStake.length) return;
    const gained = toStake.reduce((s, c) => s + RARITY[c.rarity].entries, 0);
    toStake.forEach(c => { c.staked = true; c.listed = false; });
    save();
    addPoints(10 * toStake.length, `${gained} pool entries`);
    confetti(40);
    refreshAll();
  });

  function renderRewards() {
    $("#rewards-grid").innerHTML = REWARDS.map(r => {
      const [have, need] = r.check(state);
      const done = state.claimed.includes(r.id);
      const ready = have >= need;
      return `<article class="reward ${done ? "claimed" : ""}">
        <div class="reward-art" style="background:${r.bg}">${r.emoji}</div>
        <span class="brand">${esc(r.brand)}</span>
        <h4>${esc(r.title)}</h4>
        <span class="req">${esc(r.req)}</span>
        <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${need}" aria-valuenow="${Math.min(have, need)}"><i style="width:${Math.min(100, have / need * 100)}%"></i></div>
        <span class="left">${Math.min(have, need)} / ${need}</span>
        <button class="btn ${ready && !done ? "btn-primary" : "btn-ghost"}" data-claim="${r.id}" ${ready && !done ? "" : "disabled"}>${done ? "Claimed ✓" : ready ? "Claim reward" : "Keep collecting"}</button>
      </article>`;
    }).join("");
  }
  $("#rewards-grid").addEventListener("click", e => {
    const b = e.target.closest("[data-claim]"); if (!b) return;
    const r = REWARDS.find(x => x.id === b.dataset.claim);
    state.claimed.push(r.id); save();
    confetti(120);
    addPoints(100, `Claimed ${r.title}`);
    toast(`🎉 <b>${esc(r.title)}</b> claimed! (demo: we'll notify you at launch)`);
    renderRewards();
  });

  // ---------- Games ----------
  let gameTimer = null;
  const stopTimer = () => { clearInterval(gameTimer); gameTimer = null; };
  const panel = $("#game-panel");

  $(".game-tabs").addEventListener("click", e => {
    const b = e.target.closest("[data-game]"); if (!b) return;
    $$(".game-tabs .chip").forEach(x => x.classList.toggle("on", x === b));
    startGame(b.dataset.game);
  });
  function startGame(g) { stopTimer(); ({ quiz: startQuiz, scramble: startScramble, memory: startMemory })[g](); }

  // Quiz
  function startQuiz() {
    const qs = shuffle(QUIZ).slice(0, 5);
    let i = 0, score = 0;
    const results = [];
    const show = () => {
      stopTimer();
      if (i >= qs.length) return finish();
      const q = qs[i];
      let left = 15;
      panel.innerHTML = `
        <div class="q-top">
          <div class="q-progress">${qs.map((_, k) => `<i class="${results[k] === true ? "done" : results[k] === false ? "miss" : ""}"></i>`).join("")}</div>
          <span class="q-timer" id="q-timer">${left}s</span>
        </div>
        <div class="q-card"><span class="eyebrow light">Question ${i + 1} of ${qs.length}</span><h3>${esc(q.q)}</h3></div>
        <div class="answers">${q.a.map((a, k) => `<button class="answer" data-k="${k}"><span class="k">${"ABCD"[k]}</span>${esc(a)}</button>`).join("")}</div>`;
      const answer = k => {
        stopTimer();
        const ok = k === q.c;
        $$(".answer", panel).forEach(b => {
          b.disabled = true;
          if (+b.dataset.k === q.c) b.classList.add("correct");
          else if (+b.dataset.k === k) b.classList.add("wrong");
        });
        results[i] = ok;
        if (ok) { score++; addPoints(20, "Correct answer"); }
        i++;
        setTimeout(show, 1100);
      };
      $$(".answer", panel).forEach(b => b.addEventListener("click", () => answer(+b.dataset.k)));
      gameTimer = setInterval(() => {
        left--;
        const t = $("#q-timer"); if (!t) return stopTimer();
        t.textContent = left + "s"; t.classList.toggle("low", left <= 5);
        if (left <= 0) answer(-1);
      }, 1000);
    };
    const finish = () => {
      const msg = score === 5 ? "Certified super fan. 👑" : score >= 3 ? "Solid! You know your football." : "Hmm… are you sure you're a real fan? 👀";
      if (score === 5) { confetti(100); addPoints(50, "Perfect quiz bonus"); }
      panel.innerHTML = `<div class="game-result"><div class="big">${score}/5</div><p>${msg}</p>
        <div class="row-btns"><button class="btn btn-primary" id="again">Play again</button><a href="#leaderboard" class="btn btn-ghost">See leaderboard</a></div></div>`;
      $("#again").addEventListener("click", startQuiz);
    };
    show();
  }

  // Word scramble
  function startScramble() {
    const item = pick(WORDS);
    let letters = shuffle(item.w.split(""));
    while (letters.join("") === item.w) letters = shuffle(letters);
    const used = [];
    const draw = (state_ = "") => {
      panel.innerHTML = `
        <div class="q-top"><span class="eyebrow">Unscramble the football word</span><span class="q-timer">+40 pts</span></div>
        <p class="scramble-hint">Hint: <b>${esc(item.hint)}</b></p>
        <div class="answer-row ${state_}">${item.w.split("").map((_, k) => `<span class="slot">${used[k] !== undefined ? letters[used[k]] : ""}</span>`).join("")}</div>
        <div class="scramble-letters">${letters.map((l, k) => `<button class="tile" data-i="${k}" ${used.includes(k) ? "disabled" : ""}>${l}</button>`).join("")}</div>
        <div class="row-btns">
          <button class="btn btn-ghost btn-small" id="sc-undo">Undo</button>
          <button class="btn btn-ghost btn-small" id="sc-clear">Clear</button>
          <button class="btn btn-ghost btn-small" id="sc-skip">New word</button>
        </div>`;
      $$(".tile", panel).forEach(t => t.addEventListener("click", () => {
        used.push(+t.dataset.i);
        if (used.length === item.w.length) {
          const guess = used.map(k => letters[k]).join("");
          if (guess === item.w) {
            draw("ok");
            confetti(60); addPoints(40, `Solved “${item.w}”`);
            panel.insertAdjacentHTML("beforeend", `<div class="row-btns"><button class="btn btn-primary" id="sc-next">Next word →</button></div>`);
            $$(".tile", panel).forEach(x => x.disabled = true);
            $("#sc-next").addEventListener("click", startScramble);
          } else {
            draw("bad");
            setTimeout(() => { used.length = 0; draw(); }, 600);
          }
          return;
        }
        draw();
      }));
      $("#sc-undo").addEventListener("click", () => { used.pop(); draw(); });
      $("#sc-clear").addEventListener("click", () => { used.length = 0; draw(); });
      $("#sc-skip").addEventListener("click", startScramble);
    };
    draw();
  }

  // Memory match
  function startMemory() {
    const deck = shuffle([...MEMORY_ICONS, ...MEMORY_ICONS]);
    let open = [], matched = 0, moves = 0, lock = false, start = Date.now();
    panel.innerHTML = `
      <div class="q-top"><span class="eyebrow">Match all 8 pairs</span><span class="q-timer" id="mem-moves">0 moves</span></div>
      <div class="memory-grid">${deck.map((ic, k) => `<button class="mem" data-k="${k}" aria-label="Hidden tile"><span class="front">S</span><span class="back">${ic}</span></button>`).join("")}</div>`;
    $$(".mem", panel).forEach(b => b.addEventListener("click", () => {
      if (lock || b.classList.contains("open")) return;
      b.classList.add("open"); open.push(b);
      if (open.length < 2) return;
      moves++; $("#mem-moves").textContent = moves + (moves === 1 ? " move" : " moves");
      const [a, c] = open;
      if (deck[a.dataset.k] === deck[c.dataset.k]) {
        a.classList.add("matched"); c.classList.add("matched"); open = []; matched++;
        if (matched === MEMORY_ICONS.length) {
          const secs = Math.round((Date.now() - start) / 1000);
          const pts = Math.max(20, 80 - Math.max(0, moves - 8) * 4);
          setTimeout(() => {
            confetti(80); addPoints(pts, `Memory match in ${moves} moves`);
            panel.innerHTML = `<div class="game-result"><div class="big">${moves}</div><p>moves in ${secs}s · +${pts} pts</p>
              <div class="row-btns"><button class="btn btn-primary" id="again">Play again</button></div></div>`;
            $("#again").addEventListener("click", startMemory);
          }, 500);
        }
      } else {
        lock = true;
        setTimeout(() => { a.classList.remove("open"); c.classList.remove("open"); open = []; lock = false; }, 750);
      }
    }));
  }

  // ---------- Clubs ----------
  function renderClubs() {
    $("#clubs-grid").innerHTML = TEAMS.map(t => {
      const joined = state.clubs.includes(t.id);
      const faces = shuffle(FANS).slice(0, 4).map(f => avatar(f.handle, f.color)).join("");
      return `<article class="club" style="--c1:${t.c1};--c2:${t.c2}">
        <div class="club-banner"><span class="club-crest">${t.crest}</span></div>
        <div class="club-body">
          <h4>${esc(t.name)}</h4>
          <span class="meta">${esc(t.city)} · ${fmt(t.members + (joined ? 1 : 0))} fans</span>
          <div class="club-faces">${faces}</div>
          <button class="btn btn-small ${joined ? "joined" : "btn-dark"}" data-club="${t.id}">${joined ? "✓ Joined" : "Join club"}</button>
        </div>
      </article>`;
    }).join("");
  }
  $("#clubs-grid").addEventListener("click", e => {
    const b = e.target.closest("[data-club]"); if (!b) return;
    const id = b.dataset.club;
    if (state.clubs.includes(id)) { state.clubs = state.clubs.filter(x => x !== id); save(); }
    else {
      state.clubs.push(id); save();
      addPoints(10, `Joined ${teamById[id].name}`);
      pushChat("shabiki_bot", `Karibu! @you just joined ${teamById[id].name} ${teamById[id].crest}`);
    }
    renderClubs();
  });

  function renderPlayers() {
    $("#players-row").innerHTML = PLAYERS.map(p => {
      const t = teamById[p.team], on = state.following.includes(p.id);
      return `<div class="player">
        <div class="player-face" style="--team:${t.c1};--team2:${t.c2}">${playerSVG(p)}</div>
        <b>${esc(p.name)}</b><small>${t.crest} ${esc(t.name)} · ${p.pos}</small>
        <button class="btn ${on ? "joined" : "btn-ghost"}" data-follow="${p.id}">${on ? "Following" : "+ Follow"}</button>
      </div>`;
    }).join("");
  }
  $("#players-row").addEventListener("click", e => {
    const b = e.target.closest("[data-follow]"); if (!b) return;
    const id = b.dataset.follow;
    if (state.following.includes(id)) state.following = state.following.filter(x => x !== id);
    else { state.following.push(id); toast(`Following <b>${esc(playerById[id].name)}</b>. You'll get their drops first.`); }
    save(); renderPlayers();
  });

  // ---------- Forum ----------
  function renderThreads() {
    $("#threads-list").innerHTML = THREADS.map((t, i) => {
      const v = state.votes[i] || 0;
      return `<li class="thread">
        <div class="vote">
          <button data-vote="${i}" data-dir="1" class="${v === 1 ? "on" : ""}" aria-label="Upvote">▲</button>
          <span>${fmt(t.votes + v)}</span>
          <button data-vote="${i}" data-dir="-1" class="${v === -1 ? "on" : ""}" aria-label="Downvote">▼</button>
        </div>
        <div><h5>${esc(t.title)}</h5>
          <div class="meta"><span>@${esc(t.by)}</span><span>${esc(t.club)}</span><span>💬 ${t.replies}</span><span>${t.time}</span></div>
        </div>
      </li>`;
    }).join("");
  }
  $("#threads-list").addEventListener("click", e => {
    const b = e.target.closest("[data-vote]"); if (!b) return;
    const i = b.dataset.vote, d = +b.dataset.dir;
    state.votes[i] = state.votes[i] === d ? 0 : d; save(); renderThreads();
  });

  // ---------- Chat ----------
  const chatLog = $("#chat-log");
  function pushChat(handle, text, me = false) {
    const el = document.createElement("div");
    el.className = "msg" + (me ? " me" : "");
    el.innerHTML = avatar(me ? "you" : handle, me ? "#3ddc97" : undefined);
    const bubble = document.createElement("div");
    bubble.className = "bubble-msg";
    const who = document.createElement("span"); who.className = "who"; who.textContent = me ? "You" : "@" + handle;
    bubble.append(who, document.createTextNode(text));
    el.appendChild(bubble);
    chatLog.appendChild(el);
    while (chatLog.children.length > 40) chatLog.firstChild.remove();
    chatLog.scrollTop = chatLog.scrollHeight;
  }
  let chatIdx = 0;
  CHAT_LINES.slice(0, 4).forEach(([h, t]) => pushChat(h, t)); chatIdx = 4;
  setInterval(() => {
    if (document.hidden) return;
    const [h, t] = CHAT_LINES[chatIdx++ % CHAT_LINES.length];
    pushChat(h, t);
    const oc = $("#online-count"); oc.textContent = fmt(2400 + rand(0, 120));
  }, 4200);

  $("#chat-form").addEventListener("submit", e => {
    e.preventDefault();
    const input = $("#chat-input"), text = input.value.trim();
    if (!text) return;
    sendChat(text); input.value = "";
  });
  $(".emoji-btn").addEventListener("click", e => sendChat(e.currentTarget.dataset.emoji));
  function sendChat(text) {
    pushChat("you", text, true);
    if (state.chatPts < 10) { state.chatPts++; addPoints(5, "Hyped the chat"); }
    setTimeout(() => pushChat(pick(FANS).handle, pick(["😂😂", "Facts 💯", "Karibu sana!", "Let's goooo 🔥", "Say that again 👏", "Who's your favourite player?"])), 1500);
  }

  // ---------- Leaderboard ----------
  function renderLeaderboard() {
    const me = { name: "You", handle: "you", pts: state.points, badge: state.cards.length >= 5 ? "Collector" : "Rookie", color: "#3ddc97", me: true };
    const all = [...FANS, me].sort((a, b) => b.pts - a.pts);
    const top = all.slice(0, 3);
    const order = [top[1], top[0], top[2]];
    $("#podium").innerHTML = order.map((f, k) => {
      const place = [2, 1, 3][k];
      return `<div class="pod p${place}">
        <span class="avatar" style="background:${f.color}">${place === 1 ? '<span class="crown">👑</span>' : ""}${esc(f.name[0])}</span>
        <b>${f.me ? "You!" : "@" + esc(f.handle)}</b>
        <span class="pts">${fmt(f.pts)} pts</span>
        <div class="pod-block">${place}</div>
      </div>`;
    }).join("");
    const rest = all.slice(3, 10);
    const myRank = all.findIndex(f => f.me) + 1;
    const rows = rest.map((f, k) => row(f, k + 4));
    if (myRank > 10) rows.push(`<li class="lb-row" style="justify-content:center;border-style:dashed;background:transparent;display:flex">…</li>`, row(me, myRank));
    $("#lb-list").innerHTML = rows.join("");
    function row(f, rank) {
      return `<li class="lb-row ${f.me ? "me" : ""}">
        <span class="rank">${rank}</span>${avatar(f.handle, f.color)}
        <span class="name">${f.me ? "You" : esc(f.name)}<small>@${esc(f.handle)}</small></span>
        <span class="badge">${esc(f.badge)}</span>
        <span class="score">${fmt(f.pts)}</span>
      </li>`;
    }
  }

  // ---------- Countdowns ----------
  function nextSunday() {
    const d = new Date(); const n = new Date(d);
    n.setDate(d.getDate() + ((7 - d.getDay()) % 7)); n.setHours(20, 0, 0, 0);
    if (n <= d) n.setDate(n.getDate() + 7);
    return n;
  }
  function tick() {
    const ms = nextSunday() - Date.now();
    const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60, s = Math.floor(ms / 1e3) % 60;
    const str = `${d}d ${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
    $("#pool-countdown").textContent = str;
    $("#lb-countdown").textContent = str;
  }
  setInterval(tick, 1000); tick();
  setInterval(() => {
    poolAmount += rand(500, 4500);
    $("#pool-amount").textContent = fmt(poolAmount);
    $("#pool-bar-fill").style.width = Math.min(96, 62 + (poolAmount - 25000000) / 40000) + "%";
  }, 2500);

  // ---------- Waitlist ----------
  $("#waitlist-form").addEventListener("submit", e => {
    e.preventDefault();
    state.waitlist = true; save();
    const f = e.currentTarget;
    f.innerHTML = `<p style="font-weight:700;font-size:18px">🎉 You're on the list! Look out for an SMS on launch day.</p>`;
    confetti(100);
    addPoints(25, "Joined the waitlist");
  });

  // ---------- Boot ----------
  function refreshAll() {
    renderHud(); renderPacks(); renderCollection(); renderTrades(); renderPool(); renderRewards(); renderLeaderboard();
  }
  renderHero();
  renderTicker();
  genOffers();
  renderClubs();
  renderPlayers();
  renderThreads();
  startQuiz();
  refreshAll();
  if (state.waitlist) $("#waitlist-form").innerHTML = `<p style="font-weight:700;font-size:18px">✓ You're already on the waitlist.</p>`;
})();
