/* =========================================================
   Mashabiki: interactive landing page (demo, no backend)
   State lives in localStorage so fans keep their binder.
   ========================================================= */
(() => {
  "use strict";

  // ---------- Data ----------
  // Teams and players come from roster.js (edit that file to change them).
  const ROSTER = window.SHABIKI_ROSTER;
  const TEAMS = ROSTER.teams;
  const teamById = Object.fromEntries(TEAMS.map(t => [t.id, t]));
  // Colour for a team in pickers: the flag for nations, club colours for clubs
  const teamSwatch = t => t.kind === "nation" ? t.flag : `linear-gradient(135deg, ${t.c1} 50%, ${t.c2} 50%)`;
  const PLAYERS = ROSTER.players;            // Player Watch: real players, sample cards only
  const playerById = Object.fromEntries(PLAYERS.map(p => [p.id, p]));
  // Tradeable artifacts: original "Road to 2027" artwork (artifacts.js)
  const ARTIFACTS = window.SHABIKI_ARTIFACTS.list;
  const artById = Object.fromEntries(ARTIFACTS.map(a => [a.id, a]));
  const artSVG = window.SHABIKI_ARTIFACTS.artSVG;
  const HOSTS = ["ke-lion", "tz-twiga", "ug-crane"];

  const RARITIES = ["common", "rare", "epic", "legendary"];
  const RARITY = {
    common:    { label: "Common",    mint: 10000, value: 300,   credit: 200,   stat: [45, 70] },
    rare:      { label: "Rare",      mint: 2000,  value: 1500,  credit: 800,   stat: [60, 82] },
    epic:      { label: "Epic",      mint: 500,   value: 6000,  credit: 3000,  stat: [72, 90] },
    legendary: { label: "Legendary", mint: 100,   value: 40000, credit: 12000, stat: [85, 99] },
  };
  const RARITY_COLOR = { common: "#9aa4ad", rare: "#2f8cff", epic: "#a24bff", legendary: "#ffb800" };

  const PACKS = [
    { id: "free", art: "tz-twiga",    name: "Daily Free", price: 0,    cards: 1, odds: [80, 17, 3, 0],  bg: "linear-gradient(160deg,#19c25a,#004d32)", badge: "Once a day" },
    { id: "starter", art: "ke-lion", name: "Starter",    price: 500,  cards: 2, odds: [70, 24, 5, 1],  bg: "linear-gradient(160deg,#12c6ef,#1f4fa8)" },
    { id: "pro", art: "ug-crane",     name: "Pro",        price: 2000, cards: 3, odds: [50, 35, 12, 3], bg: "linear-gradient(160deg,#b06bff,#3b1670)", badge: "Most popular" },
    { id: "legend", art: "sn-lion",  name: "Legend",     price: 5000, cards: 5, odds: [30, 40, 22, 8], bg: "linear-gradient(160deg,#ffd400,#e4232b)", badge: "Epic+ guaranteed", guarantee: "epic" },
  ];

  // Partner offers: businesses fund these perks and advertise to fans. Fan Credit is not cash.
  const OFFERS = [
    { id: "o0", icon: '<path d="M32 54V26"/><path d="M32 26c-4-8-14-10-20-6 8 0 14 2 20 6zM32 26c4-8 14-10 20-6-8 0-14 2-20 6zM32 26c-8-2-14 4-14 12 4-6 8-10 14-12zM32 26c8-2 14 4 14 12-4-6-8-10-14-12z"/><path d="M10 56c8-5 36-5 44 0"/>', partner: "Coral Bay Hotel", cat: "stay", kind: "Hotel · Zanzibar", title: "30% off a weekend stay", cost: 25000, bg: "#ffd400", featured: true },
    { id: "o1", icon: '<path d="M8 20h48v8a6 6 0 0 0 0 12v8H8v-8a6 6 0 0 0 0-12z"/><path d="M40 20v28" stroke-dasharray="3 4"/><path d="M16 30h16M16 38h12"/>', partner: "Stadium Pass", cat: "sport", kind: "Matchday · Dar es Salaam", title: "Derby ticket + fan bus", cost: 10000, bg: "#19c25a" },
    { id: "o2", icon: '<path d="M10 30h44a22 22 0 0 1-44 0z"/><path d="M20 52l-4 6M44 52l4 6"/><path d="M22 22c0-4 4-4 4-8M32 22c0-4 4-4 4-8M42 22c0-4 4-4 4-8"/>', partner: "Kilimanjaro Grill", cat: "food", kind: "Restaurant · Arusha", title: "Nyama choma for two", cost: 6000, bg: "#e4232b" },
    { id: "o3", icon: '<path d="M22 10l-14 8 6 12 6-3v27h24V27l6 3 6-12-14-8c-2 5-6 8-10 8s-8-3-10-8z"/><path d="M28 30h8"/>', partner: "Kariakoo Kits", cat: "sport", kind: "Sports shop · Dar es Salaam", title: "25% off a home jersey", cost: 8000, bg: "#12c6ef" },
    { id: "o4", icon: '<path d="M12 26h34v14a14 14 0 0 1-14 14h-6a14 14 0 0 1-14-14z"/><path d="M46 30h4a6 6 0 0 1 0 12h-5"/><path d="M22 18c0-4 4-4 4-8M32 18c0-4 4-4 4-8"/>', partner: "Mama Zuri Café", cat: "food", kind: "Café · Mwanza", title: "Chai & mandazi on matchday", cost: 1000, bg: "#f28a1c" },
    { id: "o6", icon: '<path d="M8 40h48l-6 12H14z"/><path d="M30 40V10l18 26H30"/><path d="M30 16L16 36h14"/>', partner: "Dhow Tours", cat: "leisure", kind: "Activity · Zanzibar", title: "Sunset dhow cruise for two", cost: 12000, bg: "#1f4fa8" },
    { id: "o7", icon: '<circle cx="32" cy="32" r="22"/><path d="M32 22l9 6-3 11H26l-3-11z"/><path d="M32 10v12M41 28l12-4M38 39l7 10M26 39l-7 10M23 28l-12-4"/>', partner: "Mnazi Mmoja Turf", cat: "sport", kind: "5-a-side · Dar es Salaam", title: "1 hour pitch hire for your crew", cost: 5000, bg: "#0f9a45" },
    { id: "o8", icon: '<path d="M8 32h48"/><path d="M14 22v20M20 18v28M44 18v28M50 22v20"/>', partner: "Arusha Fit Club", cat: "sport", kind: "Gym · Arusha", title: "1-week gym pass", cost: 3000, bg: "#5d6661" },
    { id: "o5", icon: '<path d="M12 52V42M24 52V34M36 52V26M48 52V16"/><path d="M8 56h48"/>', partner: "Partner network", cat: "leisure", kind: "Mobile · Tanzania", title: "10GB data bundle", cost: 0, bg: "#a24bff", needs: "hosts", req: "Own KE · TZ · UG" },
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
    { title: "Kariakoo derby predictions: Yanga or Simba? 👀", club: "Young Africans SC", by: "neema_fc", replies: 342, votes: 1204, time: "2h" },
    { title: "Rank the best kits of the season (be honest 😂)", club: "Simba SC", by: "juma_10", replies: 188, votes: 876, time: "5h" },
    { title: "I pulled a LEGENDARY on my first 500 TZS pack!!", club: "General", by: "asha.j", replies: 97, votes: 655, time: "8h" },
    { title: "Who makes the AFCON squad? Drop your XI 👇", club: "Taifa Stars", by: "tumaini", replies: 64, votes: 410, time: "1d" },
    { title: "Away day convoy to Chamazi: who's in? 🚌", club: "Azam FC", by: "omari_ultra", replies: 51, votes: 288, time: "1d" },
  ];

  const CHAT_LINES = [
    ["neema_fc", "Who's watching tonight? 🔥🔥"],
    ["barakaboy", "Just pulled an Epic from a Pro pack 😤"],
    ["asha.j", "Anyone trading a Super Eagles rare? I need 1 more for the set"],
    ["juma_10", "That last-minute goal yesterday though 😭"],
    ["rehema", "Quiz today was tough, got 4/5"],
    ["tumaini", "Super fan of the week is MINE this time 👑"],
    ["omari_ultra", "Simba nguvu moja 🦁🔴"],
    ["grace_l", "How do I get the jersey discount?"],
    ["hassan_r", "@grace_l every pack = credit. Redeem at Kariakoo Kits 👕"],
    ["marywanjiru", "Yanga daima 💚💛"],
    ["pnyerere", "Ref needs glasses 😂"],
    ["neema_fc", "Beat the Coral Bay challenge 3/3, staycation unlocked 🏝️"],
  ];

  const AVATAR_COLORS = ["#ffd6ec", "#c9f5df", "#ffe07a", "#cfe8ff", "#ffd0b0", "#e2c6ff"];

  // ---------- State ----------
  const STORE_KEY = "shabiki_v1";
  const defaultState = () => ({
    points: 0, cards: [], clubs: [], following: [], claimed: [], credit: 0, pendingCredit: 0, earned: 0, vouchers: {},
    votes: {}, chatPts: 0, uid: 1, waitlist: false,
  });
  let state;
  try { state = { ...defaultState(), ...JSON.parse(localStorage.getItem(STORE_KEY) || "{}") }; state.vouchers = state.vouchers || {}; }
  catch { state = defaultState(); }
  // Cards, points and Fan Credit live on the server (/api/cards, /api/me); never trust a saved copy
  delete state.wallet; delete state.mints; delete state.lastFree;
  state.cards = []; state.freeAvailable = false;
  const save = () => { try { const { cards, ...rest } = state; localStorage.setItem(STORE_KEY, JSON.stringify(rest)); } catch {} };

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

  // Feedback kit (fx.js): on in the phone game mode only; desktop stays as it was
  const NOFX = { tap() {}, coins() {}, sound() {}, buzz() {}, levelUp() {}, countUp(el, a, b, f) { el.textContent = f(b); } };
  const fx = () => (document.documentElement.classList.contains("game-mode") && window.MashabikiFX) || NOFX;
  function toast(html) {
    const el = document.createElement("div");
    el.className = "toast"; el.innerHTML = `<span>${html}</span>`;
    const box = $("#toasts");
    box.appendChild(el);
    while (box.children.length > 2) box.firstElementChild.remove();   // never a wall of pop-ups
    setTimeout(() => el.remove(), 3500);
  }

  function confetti(n = 80) {
    n = Math.min(n, 120);                       // budget: phones stay smooth
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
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

  // Coins fly to the counter; crossing a level gets its own moment
  function pointsFeedback(before) {
    const gained = state.points - before; if (gained <= 0) return;
    fx().coins(gained);
    const lv = levelOf(state.points);
    if (lv > levelOf(before)) setTimeout(() => fx().levelUp(LEVELS[lv][1]), 700);
  }
  function addPoints(n, why) {
    const before = state.points;
    state.points += n; save();
    pointsFeedback(before);
    renderHud(true);
    renderLeaderboard();
    if (why) toast(`<b>+${n} pts</b> · ${esc(why)}`);
  }

  // Points come back from the server after an action: show the change, bump the HUD
  function setPoints(total, why) {
    const before = state.points, n = total - state.points; state.points = total; save();
    pointsFeedback(before);
    renderHud(true); renderLeaderboard();
    if (why && n > 0) toast(`<b>+${n} pts</b> · ${esc(why)}`);
  }

  function avatar(handle, color) {
    const c = color || AVATAR_COLORS[handle.length % AVATAR_COLORS.length];
    return `<span class="avatar" style="background:${c}">${esc(handle.replace(/[^a-z]/gi, "")[0] || "?").toUpperCase()}</span>`;
  }

  // ---------- Player art: licensed photo, or a silhouette placeholder ----------
  function playerArt(p) {
    if (p.photo) return `<img src="${esc(p.photo)}" alt="" loading="lazy" decoding="async" />`;
    return `<svg viewBox="0 0 200 240" preserveAspectRatio="xMidYMax meet" aria-hidden="true" class="sil">
      <path d="M8 240 C10 196 34 176 70 168 L88 160 L112 160 L130 168 C166 176 190 196 192 240 Z" fill="#0c0c0e"/>
      <path d="M8 240 C10 196 34 176 70 168 L88 160 L112 160 L130 168 C166 176 190 196 192 240 Z" style="fill:var(--c1)" opacity=".45"/>
      <path d="M84 126 C84 146 86 156 88 162 L112 162 C114 156 116 146 116 126 Z" fill="#0c0c0e"/>
      <ellipse cx="69" cy="102" rx="6" ry="10" fill="#0c0c0e"/><ellipse cx="131" cy="102" rx="6" ry="10" fill="#0c0c0e"/>
      <ellipse cx="100" cy="98" rx="31" ry="38" fill="#0c0c0e"/>
      <path d="M68 94 C64 62 82 52 100 52 C118 52 136 62 132 94 C128 78 118 72 100 72 C82 72 72 78 68 94Z" fill="#050506"/>
      <path d="M86 162 L100 188 L114 162" fill="none" style="stroke:var(--c2)" stroke-width="4"/>
      <g fill="none" style="stroke:var(--c2)" stroke-width="2" opacity=".75">
        <path d="M131 98 C131 74 118 60 100 60"/><path d="M130 168 C166 176 190 196 192 240"/>
      </g>
      <text x="152" y="228" text-anchor="middle" font-family="Archivo, sans-serif" font-weight="900" font-size="40" fill="#fff" opacity=".18">${p.num}</text>
    </svg>`;
  }

  // Decorative QR-style code, stable per seed
  function qrSVG(seed) {
    let x = seed * 9301 + 49297, cells = "";
    for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) {
      const finder = (r < 3 && c < 3) || (r < 3 && c > 5) || (r > 5 && c < 3);
      x = (x * 9301 + 49297) % 233280;
      if (finder || x / 233280 > .5) cells += `<rect x="${c}" y="${r}" width="1" height="1"/>`;
    }
    return `<svg viewBox="-1 -1 11 11" class="qr" aria-hidden="true"><rect x="-1" y="-1" width="11" height="11" fill="#fff"/><g fill="#111">${cells}</g></svg>`;
  }

  // Real QR code to an artifact's postcard page (/p/<id>): scannable, and tappable on the card
  const SITE = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? location.origin : "https://mashabiki.app";   // links people share and scan
  const qrCache = {};
  function postcardQR(aid) {
    if (qrCache[aid]) return qrCache[aid];
    const url = `${SITE}/p/${aid}`;
    let svg;
    try {
      const q = window.qrcode(0, "L"); q.addData(url); q.make();
      const n = q.getModuleCount(); let d = "";
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
      svg = `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" class="qr" aria-hidden="true" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path fill="#111" d="${d}"/></svg>`;
    } catch { svg = qrSVG(aid.length * 7); }
    return (qrCache[aid] = `<a class="qr-link" href="/p/${aid}" aria-label="Postcard: the places behind this artifact" title="Open the postcard">${svg}</a>`);
  }

  // Stadium Rush trailer: plays (muted, looping) only while on screen, to save phone data and battery
  (function promoVideo() {
    const v = document.getElementById("rush-promo"); if (!v) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !("IntersectionObserver" in window)) return;
    new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { v.preload = "auto"; v.play().catch(() => {}); } else v.pause();
    }, { threshold: .35 }).observe(v);
  })();

  // ---------- Card rendering ----------
  // ---------- Claim order ----------
  // Every design + rarity has its own mint counter. Claim a card and you get the
  // next number: the first three fans to claim are Founders, forever printed on the card.
  const TIERS = [
    { id: "founder", label: "Founder", max: 3,    mult: 10,   note: "First 3 to claim" },
    { id: "top10",   label: "Top 10",  max: 10,   mult: 4,    note: "Claims #4–10" },
    { id: "og",      label: "OG",      max: 100,  mult: 2,    note: "Claims #11–100" },
    { id: "early",   label: "Early",   max: 1000, mult: 1.25, note: "Claims #101–1,000" },
    { id: "fan",     label: "Fan",     max: Infinity, mult: 1, note: "After #1,000" },
  ];
  const tierOf = serial => TIERS.find(t => serial <= t.max);
  const RARITY_PTS = { common: 10, rare: 40, epic: 150, legendary: 800 };
  const fanScore = c => Math.round(RARITY_PTS[c.rarity] * tierOf(c.serial).mult);
  const hash = str => [...str].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const DAY = 864e5;
  const cardValue = (rarity, serial) => Math.round(RARITY[rarity].value * tierOf(serial).mult / 50) * 50;
  // A card as /api/cards returns it → the shape the card UI draws
  const fromServer = c => ({
    uid: c.id, aid: c.design_id, rarity: c.rarity, serial: c.claim_no, claimedOn: c.claimed_at, owners: c.owners,
    claimedBy: c.first_claim ? "you" : c.first_claimer, value: cardValue(c.rarity, c.claim_no),
  });
  // Trade offers are still sample data (next step): another fan's card, claimed earlier
  function makeCard(aid, rarity, owner) {
    const serial = rand(1, 40);
    return { uid: "t" + (state.uid++) + "-" + Date.now().toString(36), aid, rarity, serial, claimedBy: owner,
      claimedOn: new Date(Date.now() - rand(1, 40) * DAY).toISOString(), owners: rand(1, 3), value: cardValue(rarity, serial) };
  }
  const randomArtifact = () => pick(ARTIFACTS).id;

  const GRADE = { common: "8.5", rare: "9", epic: "9.5", legendary: "10" };
  const DENOM = { common: 500, rare: 1000, epic: 2000, legendary: 5000 };
  function crest(t) {
    return t.kind === "nation"
      ? `<span class="crest" style="background:${t.flag}" title="${esc(t.name)}"></span>`
      : `<span class="crest club" style="background:${t.c1};color:${t.c2}" title="${esc(t.name)}">${esc(t.short.slice(0, 1))}</span>`;
  }
  const slabLabel = (qrSeed, line1, line2, line3, gradeSmall, gradeBig, cls = "") =>
    `<div class="slab-label ${cls}">${typeof qrSeed === "string" ? postcardQR(qrSeed) : qrSVG(qrSeed)}
      <div class="sl-txt"><b>${line1}</b><span>${line2}</span><span>${line3}</span></div>
      <div class="grade"><small>${gradeSmall}</small><b>${gradeBig}</b></div></div>`;

  // Tradeable artifact: a perforated stamp of original artwork, sealed in a graded slab
  const shortDate = iso => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  // Where a claim number sits in its edition, drawn as a ladder of tiers (log scale so early spots get room)
  function claimLadder(serial, mint) {
    const marks = [3, 10, 100, 1000].filter(m => m < mint);
    const pos = n => Math.log10(n) / Math.log10(mint) * 100;
    const segs = [0, ...marks.map(pos), 100];
    const ids = TIERS.map(t => t.id);
    return `<div class="ladder" aria-hidden="true">
      ${segs.slice(0, -1).map((x, i) => `<i class="lt-${ids[i]}" style="left:${x}%;width:${segs[i + 1] - x}%"></i>`).join("")}
      <b style="left:${Math.min(100, Math.max(0, pos(serial)))}%"></b>
    </div>
    <div class="ladder-ticks" aria-hidden="true"><span style="left:0">#1</span>${marks.map(m => `<span style="left:${pos(m)}%">${fmt(m)}</span>`).join("")}</div>`;
  }

  function cardHTML(c, opts = {}) {
    const a = artById[c.aid] || ARTIFACTS[0], r = RARITY[c.rarity], t = tierOf(c.serial);
    const no = String(c.serial).padStart(3, "0");
    const serial = `${no}/${fmt(r.mint)}`;
    const label = slabLabel(a.id, "Mashabiki · Road to 2027", esc(a.title), `${r.label} · #${serial}`, c.rarity === "legendary" ? "GEM MT" : "MINT", GRADE[c.rarity]);
    const flip = opts.noflip ? "" : `tabindex="0" role="button" aria-label="${esc(a.title)}, ${esc(a.nation)}, ${r.label} artifact, claim number ${c.serial}, ${t.label}. Press to flip."`;
    const by = c.claimedBy ? (c.claimedBy === "you" ? "You" : "@" + esc(c.claimedBy)) : "—";
    const nation = a.nation.includes("·") ? "Pamoja" : a.nation;
    return `<div class="card art r-${c.rarity} t-${t.id}" data-uid="${c.uid}" style="--ink:${a.ink}" ${flip}>
      <div class="card-inner">
        <div class="card-face card-front">
          ${label}
          <div class="cardbody"><div class="stamp">
            <div class="stamp-in">
              <div class="stamp-top"><span class="denom"><small>TZS</small>${fmt(DENOM[c.rarity])}</span><span class="series">Pamoja<br>Series</span></div>
              <div class="stamp-art${a.img ? " has-img" : ""}">${a.img ? `<img src="${a.img}" alt="${esc(a.nation)} artwork: ${esc(a.title)}" loading="lazy">` : artSVG(a)}${t.mult > 1 ? `<span class="claim-tag"><small>№</small>${no}<em>${t.label}</em></span>` : ""}</div>
              <div class="stamp-name">${esc(nation)}</div>
              <div class="stamp-sub">${esc(a.title)}${a.host ? " · Host 2027" : ""}</div>
            </div>
            <div class="card-shine"></div>
          </div></div>
        </div>
        <div class="card-face card-back">
          ${label}
          <div class="cardbody"><div class="stamp"><div class="stamp-in cert">
            <div class="cert-top"><span>Certificate of claim</span><span>${r.label}</span></div>
            <div class="cert-no">
              <span class="no"><small>№</small>${no}</span>
              <span class="of">of ${fmt(r.mint)}<b class="tier-pill">${t.label}</b></span>
            </div>
            ${claimLadder(c.serial, r.mint)}
            <div class="cert-rows">
              <span><small>First claimed by</small><b>${by}</b></span>
              <span><small>Claimed on</small><b>${c.claimedOn ? shortDate(c.claimedOn) : "—"}</b></span>
              <span><small>Owners so far</small><b>${c.owners || 1}</b></span>
              <span><small>Grade</small><b>${c.rarity === "legendary" ? "GEM MT" : "MINT"} ${GRADE[c.rarity]}</b></span>
            </div>
            <div class="cert-stats">
              <span><small>Fan score</small><b>${fmt(fanScore(c))}</b></span>
              <span><small>Status</small><b>${tierOf(c.serial).label}</b></span>
              <span><small>Est. value</small><b>${fmt(c.value)}</b></span>
            </div>
            <p class="cert-lore">${esc(a.lore)}</p>
            <div class="cert-foot"><span>${esc(nation)} · ${esc(a.title)}</span><span>${c.listed ? "Listed" : "Original art"}</span></div>
          </div></div></div>
        </div>
      </div>
    </div>`;
  }

  function pbBar(label, g, n) {
    const ok = typeof g === "number" && typeof n === "number" && n > 0, r = ok ? g / n : 0;
    return `<div class="pb-bar"><span>${esc(label)}</span><i><em style="width:${Math.min(100, r / .8 * 100).toFixed(0)}%"></em></i><b>${ok ? r.toFixed(2) : "—"}</b></div>`;
  }
  // Player Watch: real player, real stats, SAMPLE only (not in packs, not for sale)
  function playerCardHTML(p) {
    const t = teamById[p.nation], parts = p.name.split(" "), last = parts.pop(), first = parts.join(" ");
    const seed = p.name.length * 97 + p.num;
    const label = slabLabel(seed, "Player Watch · Sample", esc(p.name), "Not for sale", "SAMPLE", "—", "sample");
    const cs = p.club_stats, it = p.intl;
    const asof = d => d ? ` <small>as of ${esc(d)}</small>` : "";
    return `<div class="card pcard" data-pid="${p.id}" style="--c1:${t.c1};--c2:${t.c2}" tabindex="0" role="button" aria-label="${esc(p.name)} sample card. Press to flip for stats.">
      <div class="card-inner">
        <div class="card-face card-front">
          ${label}
          <div class="cardbody"><div class="cb-in">
            <div class="photo">${playerArt(p)}</div>
            <span class="vleft">${esc(p.club)} · ${esc(p.league)}</span>
            <div class="rail">
              <span class="vname">${esc(last)}</span>
              <span class="numpos"><b>${p.num}</b><small>${esc(p.pos)}</small></span>
              ${crest(t)}
              <span class="rdia">◆</span>
            </div>
            <div class="plate" style="--len:${Math.max(6, last.length)}">
              <span class="row1"><span class="first">${esc(first)}</span><span class="nation">${esc(t.name)}</span></span>
              <span class="last">${esc(last)}</span>
            </div>
            <div class="micro">${qrSVG(seed + 3)}<span>SHB</span><span>SAMPLE</span></div>
            <span class="sample-stamp">Sample</span>
            <div class="card-shine"></div>
          </div></div>
        </div>
        <div class="card-face card-back">
          ${label}
          <div class="cardbody"><div class="cb-in pback">
            <div class="pb-head">
              <div class="pb-face">${playerArt(p)}</div>
              <div class="pb-id">
                <span class="pb-first">${esc(first)}</span>
                <span class="pb-last" style="--len:${Math.max(6, last.length)}">${esc(last)}</span>
                <span class="pb-meta">${crest(t)}<span>${esc(t.name)} · ${esc(p.pos)} · #${p.num}</span></span>
              </div>
            </div>
            <div class="pb-file"><span>Season file</span><span>${esc(p.club)}</span></div>
            <div class="pb-hero">
              <b class="pb-big">${cs.goals}</b>
              <span class="pb-big-l"><b>Club goals</b><small>in ${cs.apps} apps · since ${esc(String(cs.since))}</small></span>
            </div>
            <div class="pb-bars">
              ${pbBar("Club goals / game", cs.goals, cs.apps)}
              ${pbBar(t.name + " goals / cap", it.goals, it.caps)}
            </div>
            <div class="pb-tiles">
              <span><b>${it.caps ?? "—"}</b><small>Caps</small></span>
              <span><b>${it.goals ?? "—"}</b><small>Int'l goals</small></span>
              <span><b>${cs.apps}</b><small>Club apps</small></span>
            </div>
            <ul class="pb-honours">${p.honours.slice(0, 3).map(h => `<li>${esc(h)}</li>`).join("")}</ul>
            <div class="pb-foot"><span>${cs.asOf ? "As of " + esc(cs.asOf) : esc(it.years)}</span><span>Wikipedia · Sample</span></div>
          </div></div>
        </div>
      </div>
    </div>`;
  }

  // 3D tilt + flip on any card
  function bindCardInteractions(root) {
    $$(".card[tabindex]", root).forEach(card => {
      const flip = () => card.classList.toggle("flipped");
      card.addEventListener("click", e => { if (!e.target.closest(".qr-link")) flip(); });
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
    const hp = $("#hud-points"), prev = hp.dataset.v === undefined ? state.points : +hp.dataset.v;
    hp.dataset.v = state.points;
    if (bump) fx().countUp(hp, prev, state.points, fmt); else hp.textContent = fmt(state.points);
    if (bump) {
      const el = $(".pill-points"); el.classList.remove("bump"); void el.offsetWidth; el.classList.add("bump");
    }
  }

  // ---------- Hero ----------
  // Two intro reels to compare: the player reel (default) and the nations reel
  const REELS = {
    players: { src: "assets/video/mashabiki-players", label: "Mashabiki intro: players, their numbers and the cards fans collect" },
    nations: { src: "assets/video/shabiki-hero", label: "Mashabiki intro: the Pamoja Series artifacts, claim order and partner perks" },
  };
  const GAME = () => document.documentElement.classList.contains("game-mode");
  // Phone title screen: the portrait intro plays clean, then blurs and steps back while the buttons rise in.
  // Tap anywhere (or Skip) to jump ahead; after the first time in a visit it starts settled.
  function titleScreen() {
    const hero = $(".hero-video"), v = $("#hero-reel");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let seen = false; try { seen = sessionStorage.getItem("mashabiki_intro") === "1"; } catch (e) { /* private mode */ }
    hero.classList.add("intro");
    const settle = () => {
      if (hero.classList.contains("settled")) return;
      hero.classList.add("settled");
      try { sessionStorage.setItem("mashabiki_intro", "1"); } catch (e) { /* private mode */ }
    };
    v.poster = "assets/promo/intro-portrait.jpg";
    v.src = "assets/promo/intro-portrait.mp4";
    v.setAttribute("aria-label", "Stadium Rush intro: run the pitch, beat the fans, represent your nation");
    v.addEventListener("error", () => {           // no portrait intro: fall back to the player reel, settled
      if (v.dataset.fallback) return; v.dataset.fallback = "1";
      v.poster = "assets/video/mashabiki-players-poster.jpg"; v.src = "assets/video/mashabiki-players-720.mp4"; settle();
      if (!reduce) v.play().catch(() => {});
    });
    v.addEventListener("timeupdate", () => { if (v.currentTime > 7.6) settle(); });
    hero.addEventListener("click", e => { if (!e.target.closest("a")) settle(); });
    $("#title-skip").addEventListener("click", settle);
    setTimeout(settle, 9500);                     // never leave the buttons hidden for long
    if (seen || reduce) settle();
    if (reduce) { v.dataset.still = "1"; v.pause(); return; }
    v.play().catch(settle);                       // autoplay refused: show the buttons over the poster
  }
  function renderHero() {
    const v = $("#hero-reel"); if (!v) return;
    if (GAME()) return titleScreen();
    const btn = $("#hero-pause");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const small = window.matchMedia("(max-width: 900px)").matches;
    const set = playing => { btn.textContent = playing ? "❚❚ Pause" : "▶ Play"; btn.setAttribute("aria-pressed", String(!playing)); };
    const load = key => {
      const r = REELS[key] || REELS.players;
      v.poster = r.src.replace(/(mashabiki-players|shabiki-hero)$/, "$1-poster") + ".jpg";
      v.src = r.src + (small ? "-720" : "") + ".mp4";
      v.setAttribute("aria-label", r.label);
      $$(".reel-switch [data-reel]").forEach(b => b.classList.toggle("on", b.dataset.reel === key));
      if (reduce) { v.pause(); set(false); return; }
      const p = v.play(); if (p && p.catch) p.catch(() => set(false)); set(true);
    };
    load(new URLSearchParams(location.search).get("reel") || "players");
    $(".reel-switch").addEventListener("click", e => { const b = e.target.closest("[data-reel]"); if (b) load(b.dataset.reel); });
    btn.addEventListener("click", () => { if (v.paused) { v.play(); set(true); } else { v.pause(); set(false); } });
  }
  function renderMosaic() {
    const cols = ["#e4232b", "#ffd400", "#19c25a", "#12c6ef", "#1a1a1a", "#f28a1c", "#1f4fa8", "#19c25a"];
    let k = 0, paths = "";
    const P = (cx, cy, r, a) => `${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`;
    const wheel = (cx, cy, rings) => {
      rings.forEach(([r0, r1, n], ri) => {
        for (let i = 0; i < n; i++) {
          const a0 = (i / n) * Math.PI * 2 + ri * .4, a1 = ((i + 1) / n) * Math.PI * 2 + ri * .4, big = a1 - a0 > Math.PI ? 1 : 0;
          paths += `<path d="M${P(cx, cy, r0, a0)} L${P(cx, cy, r1, a0)} A${r1} ${r1} 0 ${big} 1 ${P(cx, cy, r1, a1)} L${P(cx, cy, r0, a1)} A${r0} ${r0} 0 ${big} 0 ${P(cx, cy, r0, a0)}Z" fill="${cols[(k++ * 5 + ri) % cols.length]}"/>`;
        }
      });
    };
    wheel(-40, 360, [[0, 130, 5], [130, 290, 8], [290, 450, 11], [450, 620, 14]]);
    const left = paths; paths = "";
    wheel(1260, 330, [[0, 110, 4], [110, 260, 7], [260, 420, 10], [420, 600, 13]]);
    if (!$("#hero-mosaic")) return;
    $("#hero-mosaic").innerHTML = `<svg viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice"><g stroke="#006b45" stroke-width="16" stroke-linejoin="round"><g class="wheel wheel-l">${left}</g><g class="wheel wheel-r">${paths}</g></g></svg>`;
  }


  function renderTicker() {
    const items = [];
    const verbs = [
      (f, p, r) => `<b>@${f}</b> pulled <span class="r" style="background:${RARITY_COLOR[r]}">${RARITY[r].label.toUpperCase()}</span> ${p}`,
      (f, p) => `<b>@${f}</b> traded for ${p}`,
      (f) => `<b>@${f}</b> unlocked a derby ticket 🎟️`,
      (f) => `<b>@${f}</b> scored 5/5 on the daily quiz 🧠`,
      (f) => `<b>@${f}</b> completed the 2027 hosts set: Kenya, Tanzania, Uganda`,
      (f) => `<b>@${f}</b> beat the challenge at ${pick(["Kilimanjaro Grill", "Coral Bay Hotel", "Kariakoo Kits", "Mama Zuri Café"])} 🔓`,
    ];
    for (let i = 0; i < 12; i++) {
      const f = pick(FANS).handle, p = pick(ARTIFACTS).title, r = pick(["rare", "epic", "legendary"]);
      items.push(`<span class="ticker-item">${pick(verbs)(f, p, r)}</span>`);
    }
    $("#ticker-track").innerHTML = items.join("") + items.join(""); // doubled for seamless loop
  }

  // ---------- Packs ----------
  // Signed out, the free pack button leads to sign-in
  function freeAvailable() { return !state.account || state.freeAvailable; }

  // Sponsor ticket pool: any pack can hold a match ticket. The server rolls it and counts what's left.
  let ticketPool = null;
  function renderTickets() {
    const el = $("#tix-strip"); if (!el || !ticketPool) return;
    const live = ticketPool.status === "live";
    el.hidden = ticketPool.status === "ended";
    el.innerHTML = `<span class="tix-ico" aria-hidden="true">🎟</span><b>${fmt(ticketPool.total)} match tickets</b><span>Any pack could hold one</span>`
      + `<em>${live ? `${fmt(ticketPool.remaining)} left` : "Coming soon"}</em>`;
  }
  api("packs/open").then(r => { ticketPool = r.pool; renderTickets(); }).catch(() => {});

  function renderPacks() {
    $("#packs-grid").innerHTML = PACKS.map(pk => {
      const odds = RARITIES.map((r, i) => pk.odds[i] ? `<li><span><i style="background:${RARITY_COLOR[r]}"></i>${RARITY[r].label}</span><b>${pk.odds[i]}%</b></li>` : "").join("");
      let btn;
      if (pk.price === 0) {
        btn = freeAvailable()
          ? `<button class="btn btn-primary" data-open-pack="free">Claim free</button>`
          : `<button class="btn btn-ghost" disabled>Back tomorrow</button>`;
      } else {
        btn = `<button class="btn btn-primary" data-open-pack="${pk.id}">Rip it · ${tzs(pk.price)}</button>`;
      }
      return `<article class="pack">
        ${pk.badge ? `<span class="pack-badge">${pk.badge}</span>` : ""}
        <div class="pack-art" style="--pack-bg:${pk.bg}">
          <div class="foil">
            <span class="pack-series">Pamoja Series · 2027</span>
            <svg class="pack-emblem" aria-hidden="true"><use href="#emblem"/></svg>
            <span class="pack-window"><img src="assets/artifacts/${pk.art}.jpg" alt="" loading="lazy" /></span>
            <span class="pack-name">${pk.name.toUpperCase()}</span>
            <span class="pack-count">${pk.cards} artifact${pk.cards > 1 ? "s" : ""}</span>
          </div>
        </div>
        <span class="pack-fc"${pk.price ? "" : ' style="visibility:hidden"'}>+${fmt(pk.price * FC_PER_TZS)} FC</span><div class="pack-row"><h3>${pk.name}</h3><div class="pack-price">${pk.price ? tzs(pk.price) : "FREE"}${pk.price ? "" : "<small> daily</small>"}</div></div>
        <div class="odds-bar" aria-hidden="true">${RARITIES.map((r, i) => pk.odds[i] ? `<i style="flex:${pk.odds[i]};background:${RARITY_COLOR[r]}"></i>` : "").join("")}</div>
        <ul class="odds">${odds}</ul>
        ${btn}
      </article>`;
    }).join("");
  }

  // The server rolls the pack, hands out claim numbers and saves the cards; we only animate the result
  let opening = false, revealTicket = null;
  async function openPack(id) {
    const pk = PACKS.find(p => p.id === id);
    if (!pk || opening) return;
    if (!state.account) { toast("Sign in to open packs and keep your cards"); location.hash = "#profile"; return; }
    opening = true;
    let r;
    try { r = await api("packs/open", { pack: id }); }
    catch (e) { toast(esc(e.message)); if (e.status === 409 && pk.price === 0) { state.freeAvailable = false; refreshAll(); } return; }
    finally { opening = false; }
    if (pk.price === 0) state.freeAvailable = false;
    const pulled = r.cards.map(fromServer).sort((a, b) => RARITIES.indexOf(a.rarity) - RARITIES.indexOf(b.rarity));
    state.cards.push(...pulled);
    state.pendingCredit = r.pendingFc; state.credit = r.creditFc;
    revealPoints = r.points;
    revealTicket = r.ticket || null;
    if (revealTicket && ticketPool) { ticketPool.remaining = Math.max(0, ticketPool.remaining - 1); renderTickets(); }

    // Modal animation
    const modal = $("#pack-modal");
    $("#pack-modal-title").textContent = `Opening ${pk.name} pack…`;
    $("#pack-actions").innerHTML = "";
    const foil = `<div class="foil">
        <span class="pack-series">Pamoja Series · 2027</span>
        <svg class="pack-emblem" aria-hidden="true"><use href="#emblem"/></svg>
        <span class="pack-window"><img src="assets/artifacts/${pk.art}.jpg" alt="" /></span>
        <span class="pack-name">${pk.name.toUpperCase()}</span>
        <span class="pack-count">${pk.cards} artifact${pk.cards > 1 ? "s" : ""}</span>
      </div>`;
    $("#pack-stage").innerHTML = `<button class="sealed-pack pack-art" id="sealed" style="--pack-bg:${pk.bg}" aria-label="Tap to rip the pack">
      <span class="sp-burst" aria-hidden="true"></span>
      <span class="sp-body">${foil}</span><span class="sp-top">${foil}</span><span class="sp-hint">Tear here</span></button>`;
    openModal(modal);
    $("#pack-modal-title").textContent = "Tap the pack to rip it!";
    const sealed = $("#sealed");
    sealed.focus();
    let ripped = false;
    const rip = () => {
      if (ripped) return; ripped = true;
      sealed.classList.add("rip");
      fx().sound("tear"); fx().buzz(40);
      setTimeout(() => revealCards(pulled), 550);
    };
    sealed.addEventListener("click", rip);
    setTimeout(rip, 2200); // auto-rip if they wait
  }

  let revealPoints = 0; // the server's new points total, shown once the cards are out
  function revealCards(cards) {
    const best = cards[cards.length - 1].rarity;
    $("#pack-modal-title").textContent = best === "legendary" ? "🚨 LEGENDARY PULL! 🚨" : best === "epic" ? "Epic pull! 🔥" : "Nice pull!";
    $("#pack-stage").innerHTML = cards.map((c, i) =>
      `<div class="reveal rv-${c.rarity}" style="animation-delay:${i * .25}s"><span class="rv-glow" aria-hidden="true"></span>${cardHTML(c)}<div class="reveal-label"><span class="r-tag ${c.rarity}">${RARITY[c.rarity].label}</span><span class="rv-no">№${String(c.serial).padStart(3, "0")}</span><b>${tierOf(c.serial).label}</b></div></div>`).join("");
    bindCardInteractions($("#pack-stage"));
    const pc = cards[cards.length - 1].aid;
    if (revealTicket) {
      $("#pack-modal-title").textContent = "🎟 You won a match ticket!";
      $("#pack-stage").insertAdjacentHTML("afterbegin", `<div class="tix-win"><span>🎟 ${esc(revealTicket.title)}</span><b>${esc(revealTicket.code)}</b><small>Screenshot it. We'll message you.</small></div>`);
      setTimeout(() => { fx().sound("legendary"); fx().buzz([30, 40, 60, 40, 90]); confetti(120); }, 300);
    }
    $("#pack-actions").innerHTML = `
      <a href="/p/${pc}" class="btn btn-ghost">Postcard from ${esc(artById[pc].special ? "the hosts" : artById[pc].nation)} ✉</a>
      <a href="#collection" class="btn btn-ghost" data-close>View my binder</a>
      <a href="#spend" class="btn btn-primary" data-close>Collect Fan Credit</a>`;
    const sting = { rare: [30], epic: [30, 40, 40], legendary: [30, 40, 60, 40, 90] }[best];
    if (sting) setTimeout(() => { fx().sound(best); fx().buzz(sting); }, cards.length * 250);
    if (best === "legendary") {
      const f = document.createElement("div"); f.className = "legend-flash"; document.body.appendChild(f);
      setTimeout(() => f.remove(), 1000);
      confetti(140);
    } else if (best === "epic") confetti(60);
    const early = cards.filter(c => tierOf(c.serial).mult >= 4).sort((x, y) => x.serial - y.serial)[0];
    if (early && !revealTicket) setTimeout(() => toast(`<b>You're claimer №${early.serial}</b> of ${esc(artById[early.aid].title)}. ${tierOf(early.serial).label} status, printed on the card forever.`), 900);
    setPoints(revealPoints, `Opened ${cards.length} artifact${cards.length > 1 ? "s" : ""}`);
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
    if (!state.account) {
      grid.innerHTML = `<div class="empty"><h3>Your binder lives in your account</h3><p>Sign in to rip your free pack and keep every card.</p><a class="btn btn-primary" href="#profile">Sign in</a></div>`;
      return;
    }
    if (!state.cards.length) {
      grid.innerHTML = `<div class="empty"><h3>Binder empty</h3><p>Rip your free pack. Start the collection.</p><button class="btn btn-primary" data-open-pack="free" ${freeAvailable() ? "" : "disabled"}>${freeAvailable() ? "Claim free pack" : "Free pack used today"}</button></div>`;
      return;
    }
    if (!cards.length) { grid.innerHTML = `<div class="empty"><p>No ${filter} artifacts yet. Keep ripping!</p></div>`; return; }
    grid.innerHTML = cards.map(c => `<div class="card-wrap">${cardHTML(c)}
      <div class="card-actions">
        <button class="btn btn-ghost" data-list="${c.uid}" ${c.listed ? "disabled" : ""}>${c.listed ? "Listed" : "Sell"}</button>
        <button class="btn btn-ghost" data-chat="${c.uid}">Chat</button>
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
    const ch = e.target.closest("[data-chat]");
    if (ch) {
      // Take the card to the fan chat to haggle
      const card = state.cards.find(c => c.uid === ch.dataset.chat); if (!card) return;
      const a = artById[card.aid];
      document.getElementById("clubs").scrollIntoView();
      const input = $("#chat-input");
      input.value = `Anyone trading for my ${a.title} (${RARITY[card.rarity].label})? 👀`;
      setTimeout(() => input.focus({ preventScroll: true }), 400);
      return;
    }
    const b = e.target.closest("[data-list]"); if (!b) return;
    const card = state.cards.find(c => c.uid === b.dataset.list); if (!card) return;
    card.listed = true; save(); renderCollection();
    toast("Listed on the trade floor. Offers incoming… ⇄");
    setTimeout(() => {
      // Someone makes an offer for exactly this card, usually a fair or slightly better swap
      const upIdx = Math.min(3, RARITIES.indexOf(card.rarity) + (Math.random() < .35 ? 1 : 0));
      offers.unshift(makeOffer(card.rarity, RARITIES[upIdx], card.uid));
      renderTrades();
      toast(`<b>New offer</b> for your ${esc(artById[card.aid].title)}!`);
    }, 2500);
  });

  // ---------- Trades ----------
  let offers = [];
  function makeOffer(wantRarity, giveRarity, forUid) {
    const fan = pick(FANS);
    return { id: "o" + Math.random().toString(36).slice(2, 8), fan, want: wantRarity, give: makeCard(randomArtifact(), giveRarity, fan.handle), forUid };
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
    if (o.forUid) return state.cards.find(c => c.uid === o.forUid);
    // prefer a duplicate player, else any non-staked card of that rarity
    const pool = state.cards.filter(c => c.rarity === o.want);
    const counts = {}; state.cards.forEach(c => counts[c.aid] = (counts[c.aid] || 0) + 1);
    return pool.sort((a, b) => counts[b.aid] - counts[a.aid])[0];
  }
  function renderTrades() {
    $("#trades-list").innerHTML = offers.map(o => {
      const mine = tradeableFor(o);
      const giveA = artById[o.give.aid];
      return `<div class="trade">
        ${cardHTML(o.give, { noflip: true })}
        <div class="trade-body">
          <div class="trade-user">${avatar(o.fan.handle, o.fan.color)} @${esc(o.fan.handle)}</div>
          <div class="trade-swap">
            <span class="ts-give"><small>Gives</small><b>${esc(giveA.title)}</b><span class="r-tag ${o.give.rarity}">${RARITY[o.give.rarity].label} · №${String(o.give.serial).padStart(3, "0")}</span></span>
            <span class="ts-arrow" aria-hidden="true">⇄</span>
            <span class="ts-want"><small>Wants</small><b>${o.forUid ? "Your listed card" : "Any of yours"}</b><span class="r-tag ${o.want}">${RARITY[o.want].label}</span></span>
          </div>
          <button class="btn btn-small ${mine ? "btn-primary" : "btn-ghost"}" data-accept="${o.id}" ${mine ? "" : "disabled"}>${mine ? "Accept trade" : "Need " + (o.want === "epic" ? "an " : "a ") + RARITY[o.want].label}</button>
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

  // ---------- Spend: Fan Credit + partner offers ----------
  const FC_PER_TZS = 1; // every TZS 500 = 500 FC, for every fan
  const weekKeyStr = () => nextSunday().toISOString().slice(0, 10);
  function renderPool() {
    const gain = state.pendingCredit || 0, top = Math.max(...OFFERS.map(o => o.cost || 0));
    $("#credit-amount").textContent = fmt(state.credit);
    $("#credit-week").textContent = "week ending " + shortDate(nextSunday().toISOString());
    $("#credit-active").textContent = `${fmt(state.earned || 0)} FC`;
    $("#credit-bar").style.width = Math.min(100, state.credit / top * 100) + "%";
    const btn = $("#collect-credit");
    btn.disabled = !gain;
    btn.textContent = gain ? `Collect +${fmt(gain)} FC` : (state.earned ? "Collected ✓" : "Buy a pack first");
  }
  $("#collect-credit").addEventListener("click", async () => {
    if (!state.pendingCredit) return;
    let r;
    try { r = await api("credit/collect", {}); } catch (e) { toast(esc(e.message)); return; }
    state.pendingCredit = r.pendingFc; state.credit = state.earned = r.creditFc;
    setPoints(r.points, `+${fmt(r.gained)} Fan Credit`);
    confetti(40);
    refreshAll();
  });

  // Offers are unlocked by a short skill challenge, not bought. Credit is a level that lets you enter.
  let showAllOffers = false;
  const SHOW_N = 3;
  const hasHosts = () => HOSTS.every(h => state.cards.some(c => c.aid === h));
  const offerSeed = o => hash(o.id + weekKeyStr());
  const spotsLeft = o => Math.max(0, 4 + offerSeed(o) % 9 - (state.vouchers[o.id] ? 1 : 0));
  const goingFor = o => 18 + offerSeed(o) % 60;
  const triedToday = o => (state.tries || {})[o.id] === today();
  function renderStreak() {
    const n = (state.clears || 0) % 3;
    $("#streak").innerHTML = `<span>Beat 3 challenges → free Rare card</span><span class="dots">${[0, 1, 2].map(i => `<i class="${i < n ? "on" : ""}"></i>`).join("")}</span>`;
  }
  function renderRewards() {
    renderStreak();
    const list = [...OFFERS].sort((x, y) => (y.featured ? 1 : 0) - (x.featured ? 1 : 0) || (x.needs ? 1 : 0) - (y.needs ? 1 : 0) || x.cost - y.cost);
    const shown = showAllOffers ? list : list.slice(0, SHOW_N);
    $("#offers-more").textContent = showAllOffers ? "Show less" : `See all ${OFFERS.length} offers`;
    $("#rewards-grid").innerHTML = shown.map(o => {
      const code = state.vouchers[o.id];
      const ok = o.needs ? hasHosts() : state.credit >= o.cost;
      const have = o.needs ? HOSTS.filter(h => state.cards.some(c => c.aid === h)).length : Math.min(state.credit, o.cost);
      const need = o.needs ? 3 : o.cost;
      const tried = triedToday(o), left = spotsLeft(o);
      const label = code ? "Unlocked ✓" : !ok ? (o.needs ? "Own all 3 hosts" : `${fmt(o.cost - state.credit)} FC to enter`) : tried ? "Try again tomorrow" : left ? "Unlock it" : "Sold out";
      const live = !code && ok && !tried && left;
      return `<article class="reward offer ${code ? "claimed" : ""} ${o.featured ? "featured" : ""}">
        <div class="reward-art" style="--rc:${o.bg}">
          <svg viewBox="0 0 64 64" aria-hidden="true">${o.icon}</svg>
          <span class="reward-tag">${esc(o.kind)}</span>
          ${o.featured ? '<span class="feat-tag">Hot</span>' : ""}
        </div>
        <div class="reward-body">
          <span class="brand">${esc(o.partner)} <i class="vf" title="Vetted partner">✓ Verified</i></span>
          <h4>${esc(o.title)}</h4>
          <div class="offer-live"><span>🔥 ${goingFor(o)} going for it</span><span>${left} spots left</span></div>
          <span class="offer-cost">${o.needs ? `<small>${esc(o.req)}</small>` : `<small>Enter with</small><b>${fmt(o.cost)}</b> FC`}</span>
          <div class="credit-meter" aria-hidden="true"><i style="width:${Math.min(100, have / need * 100)}%"></i></div>
          ${code ? `<div class="voucher"><small>Show this</small><b>${code}</b></div>` : ""}
          <button class="btn ${live ? "btn-primary" : "btn-ghost"}" data-claim="${o.id}" ${live ? "" : "disabled"}>${label}</button>
        </div>
      </article>`;
    }).join("");
  }
  $("#offers-more").addEventListener("click", () => { showAllOffers = !showAllOffers; renderRewards(); });
  $("#rewards-grid").addEventListener("click", e => {
    const b = e.target.closest("[data-claim]"); if (!b || b.disabled) return;
    startChallenge(OFFERS.find(x => x.id === b.dataset.claim));
  });

  // ---------- Unlock challenge ----------
  let chTimer = null, liveTimer = null;
  const stopCh = () => { clearInterval(chTimer); clearInterval(liveTimer); };
  function startChallenge(o) {
    const modal = $("#ch-modal"), stage = $("#ch-stage");
    const qs = shuffle(QUIZ).slice(0, 3);
    let i = 0, score = 0, going = goingFor(o), left = spotsLeft(o);
    state.tries = state.tries || {}; state.tries[o.id] = today(); save();
    const liveRow = () => `<div class="ch-live"><span><i class="pulse"></i><b id="ch-going">${going}</b> fans going for it</span><span><b id="ch-left">${left}</b> spots left</span></div>`;
    stage.innerHTML = `<span class="eyebrow">${esc(o.partner)}</span><h3 id="ch-title">${esc(o.title)}</h3>${liveRow()}
      <div class="ch-intro"><p><b>3 questions · 10s each.</b> Get 2 right to unlock.</p>
      <button class="btn btn-primary btn-xl" id="ch-go">Go</button></div>`;
    openModal(modal);
    liveTimer = setInterval(() => {
      going += rand(0, 2); const g = $("#ch-going"); if (g) g.textContent = going;
    }, 1500);
    $("#ch-go").addEventListener("click", ask);
    function ask() {
      clearInterval(chTimer);
      if (i >= qs.length) return end();
      const q = qs[i]; let t = 10;
      stage.innerHTML = `<span class="eyebrow">${esc(o.partner)} · ${i + 1} of 3</span><h3 id="ch-title">${esc(q.q)}</h3>${liveRow()}
        <span class="q-timer ch-timer" id="ch-t">${t}s</span>
        <div class="answers">${q.a.map((a, k) => `<button class="answer" data-k="${k}"><span class="k">${"ABCD"[k]}</span>${esc(a)}</button>`).join("")}</div>`;
      const answer = k => {
        clearInterval(chTimer);
        $$(".answer", stage).forEach(x => { x.disabled = true; if (+x.dataset.k === q.c) x.classList.add("correct"); else if (+x.dataset.k === k) x.classList.add("wrong"); });
        if (k === q.c) score++;
        i++; setTimeout(ask, 900);
      };
      $$(".answer", stage).forEach(x => x.addEventListener("click", () => answer(+x.dataset.k)));
      chTimer = setInterval(() => { t--; const el = $("#ch-t"); if (!el) return clearInterval(chTimer); el.textContent = t + "s"; el.classList.toggle("low", t <= 3); if (t <= 0) answer(-1); }, 1000);
    }
    function end() {
      stopCh();
      const won = score >= 2;
      let extra = "";
      if (won) {
        state.vouchers[o.id] = "SHB-" + Math.random().toString(36).slice(2, 6).toUpperCase() + "-" + String(rand(10, 99));
        state.clears = (state.clears || 0) + 1;
        addPoints(50, `Unlocked at ${o.partner}`);
        save(); confetti(90);
        setTimeout(() => { fx().sound("stamp"); fx().buzz(45); }, 250);
      }
      stage.innerHTML = `<span class="eyebrow">${esc(o.partner)}</span>
        <div class="ch-score">${score}/3</div>
        <h3 id="ch-title">${won ? "Unlocked! 🔓" : "So close."}</h3>
        ${won ? `<div class="voucher"><small>Show this at ${esc(o.partner)}</small><b>${state.vouchers[o.id]}</b></div>${extra}`
              : `<p>You needed 2. Try again tomorrow.</p>`}
        <div class="modal-actions">${won ? `<a href="#collection" class="btn btn-ghost" data-close>My binder</a>` : `<a href="#play" class="btn btn-ghost" data-close>Practise in Play</a>`}<button class="btn btn-primary" data-close>Done</button></div>`;
      refreshAll();
    }
  }
  document.addEventListener("click", e => { if (e.target.closest("#ch-modal [data-close]")) stopCh(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") stopCh(); });

  // ---------- Partners: spotlight, directory, advertise ----------
  const BUSINESSES = [
    { id: "coral", name: "Coral Bay Hotel", kind: "Hotel", city: "Zanzibar", bg: "#ffd400", offer: "30% off a weekend stay", fans: 4210 },
    { id: "kili", name: "Kilimanjaro Grill", kind: "Restaurant", city: "Arusha", bg: "#e4232b", offer: "Nyama choma for two", fans: 2380 },
    { id: "turf", name: "Mnazi Mmoja Turf", kind: "5-a-side pitch", city: "Dar es Salaam", bg: "#0f9a45", offer: "1 hour pitch hire", fans: 1960 },
    { id: "kits", name: "Kariakoo Kits", kind: "Sports shop", city: "Dar es Salaam", bg: "#12c6ef", offer: "25% off a home jersey", fans: 3120 },
    { id: "dhow", name: "Dhow Tours", kind: "Activity", city: "Zanzibar", bg: "#1f4fa8", offer: "Sunset dhow cruise", fans: 1480 },
    { id: "mama", name: "Mama Zuri Café", kind: "Café", city: "Mwanza", bg: "#f28a1c", offer: "Chai & mandazi on matchday", fans: 890 },
    { id: "fit", name: "Arusha Fit Club", kind: "Gym", city: "Arusha", bg: "#5d6661", offer: "1-week gym pass", fans: 760 },
    { id: "stadium", name: "Stadium Pass", kind: "Matchday", city: "Dar es Salaam", bg: "#19c25a", offer: "Derby ticket + fan bus", fans: 5340 },
  ];
  let bizCity = "all";
  state.bizFollows = state.bizFollows || [];
  function renderPartners() {
    $("#biz-grid").innerHTML = BUSINESSES.filter(b => bizCity === "all" || b.city === bizCity).map(b => {
      const on = state.bizFollows.includes(b.id);
      const mono = b.name.split(" ").map(w => w[0]).join("").slice(0, 2);
      return `<article class="biz" style="--bc:${b.bg}">
        <div class="biz-top"><span class="biz-mono">${esc(mono)}</span><span class="biz-kind">${esc(b.kind)} · ${esc(b.city)}</span></div>
        <h4>${esc(b.name)}</h4>
        <p class="biz-offer">${esc(b.offer)}</p>
        <div class="biz-foot"><span><b>${fmt(b.fans + (on ? 1 : 0))}</b> fans</span>
          <button class="btn btn-small ${on ? "joined" : "btn-dark"}" data-follow-biz="${b.id}">${on ? "✓ Following" : "+ Follow"}</button></div>
      </article>`;
    }).join("");
    const coral = $('.spot-actions [data-follow-biz="coral"]');
    if (coral) coral.textContent = state.bizFollows.includes("coral") ? "✓ Following Coral Bay" : "+ Follow Coral Bay";
  }
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-follow-biz]"); if (!b) return;
    const id = b.dataset.followBiz, biz = BUSINESSES.find(x => x.id === id);
    if (state.bizFollows.includes(id)) state.bizFollows = state.bizFollows.filter(x => x !== id);
    else { state.bizFollows.push(id); addPoints(5, `Following ${biz.name}`); }
    save(); renderPartners();
  });
  $("#biz-cities").addEventListener("click", e => {
    const b = e.target.closest("[data-city]"); if (!b) return;
    bizCity = b.dataset.city; $$("#biz-cities .chip").forEach(x => x.classList.toggle("on", x === b)); renderPartners();
  });
  $("#biz-form").addEventListener("submit", e => {
    e.preventDefault();
    const name = e.currentTarget.querySelector("input").value.trim();
    // Demo: hand the request to the team console (admin.html) in this browser
    try {
      const f = e.currentTarget, reqs = JSON.parse(localStorage.getItem("mashabiki_requests_v1") || "[]");
      reqs.push({ id: "w" + Date.now(), name, type: f.querySelector("select").value, phoneEnd: f.querySelector('input[type="tel"]').value.replace(/\D/g, "").slice(-3), at: "Today, " + new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) });
      localStorage.setItem("mashabiki_requests_v1", JSON.stringify(reqs));
    } catch {}
    e.currentTarget.innerHTML = `<p class="biz-thanks">🏪 Asante! We'll review ${esc(name)} and send an invite if it's a fit. (Demo: nothing was sent.)</p>`;
  });
  function renderSpotRace() {
    const me = { handle: "you", pts: state.points, me: true };
    const all = [...FANS, me].sort((a, b) => b.pts - a.pts).slice(0, 3);
    const top = all[0].pts || 1;
    $("#spot-race").innerHTML = all.map((f, i) => `<div class="race-row${f.me ? " me" : ""}"><span class="race-pos">${i + 1}</span><span class="race-name">${f.me ? "You" : "@" + esc(f.handle)}</span><i><em style="width:${Math.max(4, f.pts / top * 100)}%"></em></i><b>${fmt(f.pts)}</b></div>`).join("");
  }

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

  // First action: a big "Get started" that kicks off the quiz
  function startScreen() {
    stopTimer();
    panel.innerHTML = `<div class="game-start">
        <span class="gs-badge">🧠 5 questions · 15s each</span>
        <h3>Prove it in 60 seconds.</h3>
        <button class="btn btn-primary btn-xl" id="go-quiz">Get started</button>
        <small>+20 pts per answer · +50 for 5/5</small>
      </div>`;
    $("#go-quiz").addEventListener("click", startQuiz);
  }
  document.addEventListener("click", e => {
    if (!e.target.closest("[data-get-started]")) return;
    e.preventDefault();
    showScreen(null);
    $("#play").scrollIntoView({ behavior: "smooth", block: "start" });
    $$(".game-tabs .chip").forEach(x => x.classList.toggle("on", x.dataset.game === "quiz"));
    setTimeout(startQuiz, 500);
  });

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
        <p class="next-step">Next: claim your free pack. Every pack earns offers.</p>
        <div class="row-btns"><a href="#packs" class="btn btn-primary">Claim free pack</a><button class="btn btn-ghost" id="again">Play again</button></div></div>`;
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
  // ---------- Fan clubs: grid, rooms (chat, forum, fans) and fan-made clubs ----------
  const LOUNGE = { id: "lounge", name: "Mashabiki Lounge", short: "LOUNGE", kind: "lounge", league: "Every fan, every club", city: "Everywhere", c1: "#111a15", c2: "#ffd400", members: 48210 };
  const allClubs = () => [...(state.myClubs || []), ...TEAMS];
  const clubById = id => id === "lounge" ? LOUNGE : allClubs().find(t => t.id === id);
  const clubKind = t => t.mine ? "Your club" : t.kind === "fan" ? "Fan club" : t.kind === "club" ? "Club" : t.host ? "Host nation" : "Nation";
  function renderClubs() {
    const start = `<button type="button" class="club club-new" id="start-club">
        <span class="cn-plus">+</span><b>Start a club</b><small>Your crew, your colours. Be the founder.</small></button>`;
    $("#clubs-grid").innerHTML = start + allClubs().map(t => {
      const joined = state.clubs.includes(t.id);
      const faces = shuffle(FANS).slice(0, 4).map(f => avatar(f.handle, f.color)).join("");
      return `<article class="club${t.mine ? " mine" : ""}" style="--c1:${t.c1};--c2:${t.c2}" data-room="${t.id}">
        <div class="club-banner"><span class="club-crest">${crest(t)}</span><span class="club-kind">${clubKind(t)}</span></div>
        <div class="club-body">
          <h4>${esc(t.name)}</h4>
          <span class="meta">${esc(t.kind === "nation" ? t.short : t.league)}</span>
          <div class="club-stats"><b>${fmt(t.members + (joined && !t.mine ? 1 : 0))}</b><small>fans</small><div class="club-faces">${t.mine ? avatar("you", "#3ddc97") : faces}</div></div>
          ${joined ? `<button class="btn btn-small btn-primary" data-room="${t.id}">Open club →</button>`
                   : `<button class="btn btn-small btn-dark" data-club="${t.id}">Join club</button>`}
        </div>
      </article>`;
    }).join("");
  }
  function joinClub(id) {
    if (state.clubs.includes(id)) return;
    state.clubs.push(id); save();
    addPoints(10, `Joined ${clubById(id).name}`);
    pushChat("mashabiki_bot", `Karibu! @you just joined ${clubById(id).name} 🎉`);
  }
  $("#clubs-grid").addEventListener("click", e => {
    if (e.target.closest("#start-club")) return openCreateClub();
    const j = e.target.closest("[data-club]");
    if (j) { joinClub(j.dataset.club); renderClubs(); return openRoom(j.dataset.club, "chat"); }
    const r = e.target.closest("[data-room]");
    if (r) openRoom(r.dataset.room, "chat");
  });

  // Room content. Seeds are made up per club; the fan's own posts are saved.
  const ROOM_CHAT = t => [
    ["neema_fc", `${t.short} mpaka mwisho! 💪`],
    ["juma_10", "Who's going to the next game? 🎟️"],
    ["asha.j", `Anyone got a ${t.name} card to trade? Need it for my set`],
    ["omari_ultra", `Watch party in ${t.city || "town"} this weekend?`],
    ["rehema", "Predictions: 2-1 to us 😤"],
    ["tumaini", "Karibu to all the new members 👋"],
    ["barakaboy", "That last game had me shouting at the TV 😂"],
    ["grace_l", "Who's doing the quiz streak this week?"],
  ];
  const ROOM_THREADS = t => [
    { title: `Best ${t.short} moment of all time? 🏆`, by: "tumaini", votes: 214, time: "3h",
      body: "Mine was the last-minute winner. Stadium went crazy.", replies: [["juma_10", "That night was unreal 😭"], ["asha.j", "Still have the video on my phone"]] },
    { title: `Matchday meet-up spots${t.city && t.city !== "Everywhere" ? " in " + t.city : ""}`, by: "omari_ultra", votes: 131, time: "9h",
      body: "Drop the best place to watch with other fans. Good screen, cold drinks.", replies: [["rehema", "Mama Zuri Café has a big screen 📺"]] },
    { title: "Rate our season so far /10", by: "neema_fc", votes: 88, time: "1d",
      body: "Be honest. I'm saying 7.", replies: [["barakaboy", "6. The defence needs work"], ["grace_l", "8! Too harsh guys"]] },
  ];
  const teamForThread = th => th.club === "General" ? "lounge" : (TEAMS.find(x => x.name === th.club || x.short === th.club.toUpperCase()) || {}).id;
  function roomThreads(id) {
    const t = clubById(id);
    const global = THREADS.map((th, i) => ({ ...th, key: "g" + i, body: "", replies: [] })).filter(th => teamForThread(th) === id);
    const seeds = ROOM_THREADS(t).map((th, k) => ({ ...th, key: id + "-s" + k }));
    const mine = ((state.userThreads || {})[id] || []);
    return [...mine, ...global, ...seeds].map(th => ({ ...th, replies: [...th.replies, ...((state.replies || {})[th.key] || [])] }));
  }

  let roomTimer = null, room = { id: null, tab: "chat", thread: null };
  const stopRoom = () => clearInterval(roomTimer);
  function openRoom(id, tab = "chat", threadKey = null) {
    room = { id, tab, thread: threadKey };
    renderRoom();
    const m = $("#club-modal"); if (!m.classList.contains("open")) openModal(m);
  }
  function renderRoom() {
    stopRoom();
    const t = clubById(room.id); if (!t) return;
    const joined = room.id === "lounge" || state.clubs.includes(room.id);
    const online = t.mine ? 1 : Math.round(t.members * .017) + rand(0, 20);
    const role = t.mine ? "Founder 👑" : joined ? "Member" : "Visitor";
    $("#room").innerHTML = `
      <div class="room-head" style="--c1:${t.c1};--c2:${t.c2}">
        <span class="club-crest">${t.id === "lounge" ? '<span class="crest club" style="background:#111a15;color:#ffd400">M</span>' : crest(t)}</span>
        <div class="room-title">
          <span class="club-kind">${t.id === "lounge" ? "Open to all" : clubKind(t)}</span>
          <h3>${esc(t.name)}</h3>
          <span class="room-meta">${(n => fmt(n) + (n === 1 ? " fan" : " fans"))(t.members + (joined && !t.mine && t.id !== "lounge" ? 1 : 0))} · <i class="dot"></i>${fmt(online)} online · You: <b>${role}</b></span>
        </div>
        ${joined ? "" : `<button class="btn btn-primary" data-room-join>Join club</button>`}
      </div>
      <div class="room-tabs" role="tablist">
        ${[["chat", "💬 Chat"], ["forum", "🧵 Forum"], ["fans", "🏅 Fans"]].map(([k, l]) => `<button class="chip ${room.tab === k ? "on" : ""}" data-room-tab="${k}">${l}</button>`).join("")}
      </div>
      <div class="room-panel" id="room-panel"></div>
      ${t.mine ? `<div class="room-foot"><button class="btn btn-small btn-ghost" data-room-invite>Copy invite link</button></div>`
        : joined && t.id !== "lounge" ? `<div class="room-foot"><button class="link-btn" data-room-leave>Leave club</button></div>` : ""}`;
    ({ chat: roomChat, forum: roomForum, fans: roomFans })[room.tab](t, joined);
  }
  function roomMsg(handle, text, me) {
    const log = $("#room-log"); if (!log) return;
    const el = document.createElement("div");
    el.className = "msg" + (me ? " me" : "");
    el.innerHTML = avatar(me ? "you" : handle, me ? "#3ddc97" : undefined);
    const bubble = document.createElement("div"); bubble.className = "bubble-msg";
    const who = document.createElement("span"); who.className = "who"; who.textContent = me ? "You" : "@" + handle;
    bubble.append(who, document.createTextNode(text)); el.appendChild(bubble);
    log.appendChild(el); log.scrollTop = log.scrollHeight;
  }
  function roomChat(t, joined) {
    const lines = ROOM_CHAT(t), saved = ((state.roomChat || {})[t.id] || []);
    $("#room-panel").innerHTML = `<div class="chat room-chat">
        <div class="chat-log" id="room-log" aria-live="polite"></div>
        ${joined ? `<form class="chat-form" id="room-form">
          <input type="text" id="room-input" placeholder="Message ${esc(t.short)} fans…" maxlength="140" autocomplete="off" />
          <button type="button" class="emoji-btn" data-room-emoji="🔥" aria-label="Send fire">🔥</button>
          <button type="submit" class="btn btn-primary btn-small">Send</button></form>`
        : `<div class="room-locked">Join the club to chat. <button class="btn btn-small btn-primary" data-room-join>Join club</button></div>`}
      </div>`;
    if (t.mine && !saved.length) roomMsg("mashabiki_bot", `Your club is live 🎉 Share the invite link so your crew can join.`);
    else lines.slice(0, 4).forEach(([h, x]) => roomMsg(h, x));
    saved.forEach(([h, x]) => roomMsg(h, x, h === "you"));
    let k = 4;
    if (!t.mine) roomTimer = setInterval(() => { if (!document.hidden) { const [h, x] = lines[k++ % lines.length]; roomMsg(h, x); } }, 3800);
    const send = text => {
      text = text.trim(); if (!text) return;
      state.roomChat = state.roomChat || {}; const arr = state.roomChat[t.id] = state.roomChat[t.id] || [];
      arr.push(["you", text]); roomMsg("you", text, true);
      if (state.chatPts < 10) { state.chatPts++; addPoints(5, "Hyped the chat"); }
      if (!t.mine) setTimeout(() => { const r = [pick(FANS).handle, pick(["Facts 💯", "😂😂", "Karibu!", "Let's goooo 🔥", `${t.short} all day 💪`])]; arr.push(r); roomMsg(r[0], r[1]); save(); }, 1400);
      while (arr.length > 30) arr.shift();
      save();
    };
    const f = $("#room-form");
    if (f) {
      f.addEventListener("submit", e => { e.preventDefault(); send($("#room-input").value); $("#room-input").value = ""; });
      $("[data-room-emoji]").addEventListener("click", () => send("🔥"));
    }
  }
  function roomForum(t, joined) {
    const list = roomThreads(t.id);
    const th = room.thread && list.find(x => x.key === room.thread);
    if (th) {
      $("#room-panel").innerHTML = `<div class="thread-view">
          <button class="link-btn" data-thread-back>← All threads</button>
          <div class="tv-post"><h4>${esc(th.title)}</h4><span class="tv-by">@${esc(th.by)} · ${esc(th.time)}</span>${th.body ? `<p>${esc(th.body)}</p>` : ""}</div>
          <ul class="tv-replies">${th.replies.map(([h, x]) => `<li>${avatar(h, h === "you" ? "#3ddc97" : undefined)}<div><b>${h === "you" ? "You" : "@" + esc(h)}</b><p>${esc(x)}</p></div></li>`).join("") || `<li class="tv-empty">No replies yet. Be first.</li>`}</ul>
          ${joined ? `<form class="chat-form" id="reply-form"><input id="reply-input" maxlength="200" placeholder="Write a reply…" autocomplete="off" /><button class="btn btn-primary btn-small">Reply</button></form>`
                   : `<div class="room-locked">Join the club to reply. <button class="btn btn-small btn-primary" data-room-join>Join club</button></div>`}
        </div>`;
      const f = $("#reply-form");
      if (f) f.addEventListener("submit", e => {
        e.preventDefault(); const v = $("#reply-input").value.trim(); if (!v) return;
        state.replies = state.replies || {}; (state.replies[th.key] = state.replies[th.key] || []).push(["you", v]);
        save(); addPoints(10, "Replied in the forum"); renderRoom();
      });
      return;
    }
    $("#room-panel").innerHTML = `
      ${joined ? `<form class="new-thread" id="new-thread"><input id="nt-input" maxlength="90" placeholder="Start a thread: ask, predict, hype…" autocomplete="off" /><button class="btn btn-primary btn-small">Post</button></form>` : ""}
      <ul class="threads">${list.map(x => `<li class="thread" data-thread="${x.key}">
          <div class="vote"><span>${fmt(x.votes)}</span><small>votes</small></div>
          <div><h5>${esc(x.title)}</h5><div class="meta"><span>@${esc(x.by)}</span><span>💬 ${x.replies.length + (x.key[0] === "g" ? THREADS[+x.key.slice(1)].replies : 0)}</span><span>${esc(x.time)}</span></div></div>
        </li>`).join("")}</ul>`;
    const nt = $("#new-thread");
    if (nt) nt.addEventListener("submit", e => {
      e.preventDefault(); const v = $("#nt-input").value.trim(); if (!v) return;
      state.userThreads = state.userThreads || {};
      const key = "u" + (state.uid++);
      (state.userThreads[t.id] = state.userThreads[t.id] || []).unshift({ key, title: v, by: "you", votes: 1, time: "now", body: "", replies: [] });
      save(); addPoints(20, "Started a thread"); room.thread = key; renderRoom();
    });
  }
  function roomFans(t, joined) {
    const me = { handle: myHandle(), name: "You", pts: state.points, color: "#3ddc97", me: true };
    const crew = t.mine ? [me] : [...shuffle(FANS).slice(0, 6), ...(joined ? [me] : [])].sort((a, b) => b.pts - a.pts);
    $("#room-panel").innerHTML = `<ol class="room-fans">${crew.map((f, i) => `<li class="${f.me ? "me" : ""}">
        <span class="rf-rank">${i + 1}</span>${avatar(f.handle, f.color)}
        <span class="rf-name">${f.me ? "You" : "@" + esc(f.handle)}<small>${i === 0 ? "Club captain 👑" : t.mine && f.me ? "Founder" : "Member"}</small></span>
        <b>${fmt(f.pts)}</b></li>`).join("")}</ol>
      <p class="room-note">${t.mine ? "Invite your crew. Every member who joins earns you +10 pts." : "Top fan on Sunday becomes club captain."}</p>`;
  }
  $("#room").addEventListener("click", e => {
    const tab = e.target.closest("[data-room-tab]");
    if (tab) { room.tab = tab.dataset.roomTab; room.thread = null; return renderRoom(); }
    if (e.target.closest("[data-room-join]")) { joinClub(room.id); renderClubs(); return renderRoom(); }
    const th = e.target.closest("[data-thread]");
    if (th) { room.thread = th.dataset.thread; return renderRoom(); }
    if (e.target.closest("[data-thread-back]")) { room.thread = null; return renderRoom(); }
    if (e.target.closest("[data-room-leave]")) {
      state.clubs = state.clubs.filter(x => x !== room.id); save(); renderClubs();
      toast(`You left ${esc(clubById(room.id).name)}`); return renderRoom();
    }
    if (e.target.closest("[data-room-invite]")) {
      const link = SITE + "/#clubs";
      (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).catch(() => {});
      toast("Invite link copied (demo) 📋");
    }
  });
  document.addEventListener("click", e => { if (e.target.closest("#club-modal [data-close]")) stopRoom(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") stopRoom(); });

  // Start a club
  const CLUB_COLOURS = [["#0a7d38", "#f6d200"], ["#c8102e", "#ffd400"], ["#0b4ea2", "#6fb6ff"], ["#111a15", "#3ddc97"], ["#f77f00", "#ffe07a"], ["#6b2fb3", "#e2c6ff"]];
  function openCreateClub() {
    stopRoom(); room = { id: null };
    const opts = TEAMS.map(t => `<option value="${t.id}" data-swatch="${esc(teamSwatch(t))}">${esc(t.name)}</option>`).join("");
    $("#room").innerHTML = `<form class="create-club" id="create-club">
        <span class="eyebrow">Start a club</span>
        <h3>Your crew. Your colours.</h3>
        <label>Club name<input id="cc-name" required maxlength="28" placeholder="e.g. Kariakoo Ultras" /></label>
        <label>Who do you back?<select id="cc-team"><option value="">Our own crew</option>${opts}</select></label>
        <label>City<input id="cc-city" maxlength="24" placeholder="Dar es Salaam" /></label>
        <fieldset><legend>Colours</legend><div class="cc-swatches">${CLUB_COLOURS.map(([a, b], i) => `<label class="cc-sw" style="--c1:${a};--c2:${b}"><input type="radio" name="cc-col" value="${i}" ${i ? "" : "checked"} /><span></span></label>`).join("")}</div></fieldset>
        <button class="btn btn-primary btn-xl" type="submit">Create club · +30 pts</button>
        <p class="room-note">Fan-run clubs aren't official club or federation groups.</p>
      </form>`;
    const m = $("#club-modal"); if (!m.classList.contains("open")) openModal(m);
    $("#cc-name").focus();
    $("#create-club").addEventListener("submit", e => {
      e.preventDefault();
      const name = $("#cc-name").value.trim(); if (!name) return;
      const team = teamById[$("#cc-team").value];
      const [c1, c2] = CLUB_COLOURS[+$('input[name="cc-col"]:checked').value];
      const id = "my" + (state.uid++);
      state.myClubs = state.myClubs || [];
      state.myClubs.unshift({ id, name, short: name.split(/\s+/)[0].toUpperCase().slice(0, 12), kind: "fan", mine: true,
        league: team ? `${team.name} fan club` : "Fan-run club", city: $("#cc-city").value.trim() || "Tanzania", c1, c2, members: 1 });
      state.clubs.push(id); save();
      addPoints(30, `Started ${name}`); confetti(60);
      renderClubs(); openRoom(id, "chat");
    });
  }

  function renderPlayers() {
    $("#watch-grid").innerHTML = PLAYERS.map(p => {
      const on = state.following.includes(p.id);
      const credit = p.photoCredit
        ? `Photo: <a href="${esc(p.photoCredit.page)}" target="_blank" rel="noopener">${esc(p.photoCredit.artist)}</a>, ${esc(p.photoCredit.license)}, via Wikimedia Commons`
        : "Photo pending licence";
      return `<div class="card-wrap watch">${playerCardHTML(p)}
        <div class="card-actions"><button class="btn ${on ? "joined" : "btn-ghost"}" data-follow="${p.id}">${on ? "✓ Following" : "+ Follow"}</button></div>
        <p class="credit">${credit} · <a href="${esc(p.wiki)}" target="_blank" rel="noopener">Stats source</a></p>
      </div>`;
    }).join("");
    bindCardInteractions($("#watch-grid"));
  }
  $("#watch-grid").addEventListener("click", e => {
    const b = e.target.closest("[data-follow]"); if (!b) return;
    e.stopPropagation();
    const id = b.dataset.follow;
    if (state.following.includes(id)) state.following = state.following.filter(x => x !== id);
    else { state.following.push(id); toast(`Following <b>${esc(playerById[id].name)}</b>. We'll tell you when their official card drops.`); }
    save(); renderPlayers();
  });

  // ---------- Forum ----------
  let threadSort = "hot";
  $(".forum-head .filters").addEventListener("click", e => {
    const c = e.target.closest(".chip"); if (!c) return;
    threadSort = c.textContent.trim().toLowerCase() === "new" ? "new" : "hot";
    $$(".forum-head .filters .chip").forEach(x => x.classList.toggle("on", x === c)); renderThreads();
  });
  function renderThreads() {
    const order = THREADS.map((t, i) => i);
    if (threadSort === "hot") order.sort((x, y) => (THREADS[y].votes + (state.votes[y] || 0)) - (THREADS[x].votes + (state.votes[x] || 0)));
    else order.reverse();
    $("#threads-list").innerHTML = order.map(i => { const t = THREADS[i];
      const v = state.votes[i] || 0;
      const tm = TEAMS.find(x => x.name === t.club || x.short === t.club.toUpperCase());
      return `<li class="thread${i === 0 ? " hot" : ""}" data-i="${i}" tabindex="0">
        <div class="vote">
          <button data-vote="${i}" data-dir="1" class="${v === 1 ? "on" : ""}" aria-label="Upvote">▲</button>
          <span>${fmt(t.votes + v)}</span>
          <button data-vote="${i}" data-dir="-1" class="${v === -1 ? "on" : ""}" aria-label="Downvote">▼</button>
        </div>
        <div><h5>${esc(t.title)}</h5>
          <div class="meta"><span class="club-tag"${tm ? ` style="--c1:${tm.c1};--c2:${tm.c2}"` : ""}>${esc(t.club)}</span><span>@${esc(t.by)}</span><span>💬 ${t.replies}</span><span>${t.time}</span></div>
        </div>
      </li>`;
    }).join("");
  }
  $("#threads-list").addEventListener("click", e => {
    const b = e.target.closest("[data-vote]");
    if (!b) { const li = e.target.closest(".thread"); if (li) { const i = +li.dataset.i; openRoom(teamForThread(THREADS[i]) || "lounge", "forum", "g" + i); } return; }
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
  // A message sent anywhere (matchday chat, club rooms, replies) pops
  document.addEventListener("submit", e => { if (e.target.closest(".chat-form")) { fx().sound("pop"); fx().buzz(8); } }, true);
  function sendChat(text) {
    pushChat("you", text, true);
    if (state.chatPts < 10) { state.chatPts++; addPoints(5, "Hyped the chat"); }
    setTimeout(() => pushChat(pick(FANS).handle, pick(["😂😂", "Facts 💯", "Karibu sana!", "Let's goooo 🔥", "Say that again 👏", "Who's your favourite player?"])), 1500);
  }

  // ---------- Leaderboard ----------
  function renderLeaderboard() {
    const me = { name: "You", handle: myHandle(), pts: state.points, badge: state.cards.length >= 5 ? "Collector" : "Rookie", color: "#3ddc97", me: true };
    const all = [...FANS, me].sort((a, b) => b.pts - a.pts);
    const top = all.slice(0, 3);
    const order = [top[1], top[0], top[2]];
    $("#podium").innerHTML = order.map((f, k) => {
      const place = [2, 1, 3][k];
      return `<div class="pod p${place}">
        <span class="avatar" style="background:${f.color}">${place === 1 ? '<span class="crown">👑</span>' : ""}${esc(f.name[0])}</span>
        <b>${f.me ? "You!" : "@" + esc(f.handle)}</b>
        <span class="pts">${fmt(f.pts)} pts</span>
        <div class="pod-block"><span class="pod-no">${place}</span><small>${["", "Super fan of the week", "Runner-up", "Third"][place]}</small></div>
      </div>`;
    }).join("");
    const rest = all.slice(3, 10);
    const myRank = all.findIndex(f => f.me) + 1;
    lastRank = myRank;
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

  // ---------- Fan account & profile ----------
  // ---------- Account: phone sign-in against /api ----------
  // The server owns the account (users + fans tables). The browser keeps only a copy for rendering.
  async function api(path, body) {
    const r = await fetch("/api/" + path, body === undefined ? { credentials: "same-origin" }
      : { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(data.error || "Something went wrong. Try again."); e.status = r.status; e.field = data.field; throw e; }
    return data;
  }
  function applyMe(me) {
    if (me && me.signedIn && me.fan) {
      const f = me.fan;
      state.account = { id: f.fan_code, handle: f.handle, team: f.team, phone: me.phone, since: f.created_at };
      state.points = f.points; state.credit = state.earned = f.credit_fc; state.pendingCredit = f.pending_fc;
      if (!state.clubs.includes(f.team)) state.clubs.push(f.team);
    } else { delete state.account; state.cards = []; state.freeAvailable = false; }
    save();
  }
  async function loadCards() {
    if (!state.account) return;
    const r = await api("cards");
    state.cards = r.cards.map(fromServer); state.freeAvailable = r.freeAvailable;
  }
  // Bumped on every sign-in and sign-out, so an account check that started before one is ignored when it returns
  let authGen = 0;
  async function loadMe() {
    const gen = authGen;
    try {
      const me = await api("me");
      if (gen !== authGen) return;
      applyMe(me);
      await loadCards();
      if (gen !== authGen) return;
      if (me.signedIn && !me.fan) signup = { step: "profile" };
    } catch { if (gen !== authGen) return; signup.offline = true; }
    refreshAll(); renderClubs();
  }
  const myHandle = () => (state.account && state.account.handle) || "you";
  const LEVELS = [[0, "Rookie"], [500, "Fan"], [2000, "Super fan"], [5000, "Legend"]];
  const levelOf = pts => { let i = 0; LEVELS.forEach(([min], k) => { if (pts >= min) i = k; }); return i; };
  // Not signed in: "auth" (username + password, mode signup|login). "profile" is only for older phone accounts with no Fan ID yet.
  let signup = { step: "auth", mode: "signup" };
  const cleanHandle = v => String(v || "").trim().toLowerCase().replace(/^@/, "");
  // Live "is this username free?" under the username box
  function watchHandle(input, hint) {
    let timer;
    input.addEventListener("input", () => {
      clearTimeout(timer);
      const h = cleanHandle(input.value);
      if (!/^[a-z0-9_.]{3,16}$/.test(h)) { hint.textContent = h ? "3–16 letters, numbers, _ or ." : ""; return; }
      timer = setTimeout(async () => {
        try { const r = await api("handles?h=" + encodeURIComponent(h)); if (cleanHandle(input.value) === h) hint.textContent = r.available ? `✓ @${h} is free` : `@${h} is taken. Try another.`; }
        catch { hint.textContent = ""; }
      }, 300);
    });
  }
  function renderHudMe() {
    const a = state.account;
    $("#hud-av").textContent = a ? a.handle[0].toUpperCase() : "+";
    $("#hud-av").style.background = a ? (teamById[a.team] || {}).c1 || "#3ddc97" : "";
    $("#hud-handle").textContent = a ? "@" + a.handle : "Sign in";
    $("#hud-me").classList.toggle("signed", !!a);
    const tp = $("#tb-profile"); if (tp) tp.textContent = a ? "@" + a.handle : "Sign in";
  }
  // Disable the submit button while a request runs; show the server's error under the form
  async function busy(form, fn, button) {
    const btn = button || form.querySelector("button[type=submit]"), label = btn.textContent, err = form.querySelector(".acct-err");
    btn.disabled = true; btn.textContent = "One moment…"; err.textContent = "";
    try { await fn(); } catch (e) { err.textContent = e.message; } finally { if (btn.isConnected) { btn.disabled = false; btn.textContent = label; } }
  }
  function renderProfile() {
    renderHudMe();
    const box = $("#profile-body"), a = state.account;
    if (!a && signup.step === "auth") {
      const isNew = signup.mode === "signup";
      // Redrawn while the fan is typing (e.g. the account check finishing on a slow network): keep what they typed
      const prev = $("#auth-form"), focused = prev && prev.contains(document.activeElement) ? document.activeElement.id : null;
      const typedPass = prev && $("#su-pass") ? $("#su-pass").value : "";
      if (prev) { signup.handle = cleanHandle($("#su-handle").value); if ($("#su-team")) signup.team = $("#su-team").value; }
      const opts = TEAMS.map(t => `<option value="${t.id}" data-swatch="${esc(teamSwatch(t))}" ${t.id === signup.team ? "selected" : ""}>${esc(t.name)}</option>`).join("");
      box.innerHTML = `<div class="acct-wrap">
        <form class="acct-card" id="auth-form" novalidate>
          <div class="auth-switch" role="tablist" aria-label="Account">
            <button type="button" role="tab" data-mode="signup" aria-selected="${isNew}">New here</button>
            <button type="button" role="tab" data-mode="login" aria-selected="${!isNew}">I have an account</button>
          </div>
          <h3>${isNew ? "Create your fan account" : "Welcome back"}</h3>
          <p class="acct-sub">${isNew ? "Keep your cards, points and vouchers. Get your Fan ID. <b>+50 pts</b>" : "Sign in with your username and password."}</p>
          <label>Username<span class="phone-in" data-field="handle"><em>@</em><input id="su-handle" maxlength="16" placeholder="kariakoo_kid" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" value="${esc(signup.handle || "")}" /></span></label>
          ${isNew ? `<small class="acct-fine" id="su-handle-hint" aria-live="polite"></small>` : ""}
          <label>Password<span class="phone-in pw-in" data-field="password"><input id="su-pass" type="password" maxlength="128" autocomplete="${isNew ? "new-password" : "current-password"}" ${isNew ? 'placeholder="At least 8 characters"' : ""} /><button type="button" class="pw-eye" id="su-eye" aria-pressed="false" aria-controls="su-pass">Show</button></span></label>
          ${isNew ? `<label>Your team<select id="su-team" data-field="team"><option value="">Pick one</option>${opts}</select></label>` : ""}
          <p class="acct-err" id="su-err" role="alert">${signup.offline ? "Can't reach Mashabiki right now. Check your connection and reload." : ""}</p>
          <button class="btn btn-primary btn-xl" type="submit">${isNew ? "Create my Fan ID" : "Sign in"}</button>
          <small class="acct-fine">${isNew ? "We can't reset passwords yet, so keep yours somewhere safe." : "Forgot your password? We can't reset it yet. Contact us and we'll help."}</small>
        </form>
        ${perksHTML()}
      </div>`;
      const form = $("#auth-form"), handleIn = $("#su-handle"), passIn = $("#su-pass");
      passIn.value = typedPass;
      if (focused && document.getElementById(focused)) document.getElementById(focused).focus();
      if (isNew) watchHandle(handleIn, $("#su-handle-hint"));
      form.querySelectorAll(".auth-switch [data-mode]").forEach(b => b.addEventListener("click", () => {
        if (b.dataset.mode === signup.mode) return;
        signup = { step: "auth", mode: b.dataset.mode, handle: cleanHandle(handleIn.value), team: isNew ? $("#su-team").value : signup.team };
        passIn.value = ""; renderProfile(); $("#su-handle").focus();
      }));
      $("#su-eye").addEventListener("click", e => {
        const show = passIn.type === "password"; passIn.type = show ? "text" : "password";
        e.currentTarget.textContent = show ? "Hide" : "Show"; e.currentTarget.setAttribute("aria-pressed", show); passIn.focus();
      });
      form.addEventListener("input", e => { const f = e.target.closest("[data-field]") || e.target; f.classList.remove("is-invalid"); });
      // Outline the field that's wrong (the team list is drawn by ui-select.js, so outline its button)
      const mark = field => {
        let el = field && form.querySelector(`[data-field="${field}"]`);
        if (el && el.tagName === "SELECT") el = (el.closest(".msel") && el.closest(".msel").querySelector(".msel-btn")) || el;
        if (el) el.classList.add("is-invalid");
      };
      const flag = (field, msg) => {
        form.querySelectorAll(".is-invalid").forEach(x => x.classList.remove("is-invalid"));
        mark(field); $("#su-err").textContent = msg;
      };
      form.addEventListener("submit", e => {
        e.preventDefault();
        const handle = cleanHandle(handleIn.value), password = passIn.value, team = isNew ? $("#su-team").value : undefined;
        if (!/^[a-z0-9_.]{3,16}$/.test(handle)) return flag("handle", isNew ? "Username: 3–16 letters, numbers, _ or ." : "Enter your username.");
        if (isNew && password.length < 8) return flag("password", "Password: at least 8 characters.");
        if (!isNew && !password) return flag("password", "Enter your password.");
        if (isNew && !team) return flag("team", "Pick your team.");
        busy(form, async () => {
          try { await api("auth/password", { mode: signup.mode, handle, password, team }); }
          catch (err) { mark(err.field); throw err; }
          authGen++;
          applyMe(await api("me")); await loadCards();
          signup = { step: "auth", mode: "login" };
          refreshAll(); renderClubs();
          if (isNew) { renderHud(true); toast(`<b>+50 pts</b> · Fan account created`); confetti(90); }
          else toast(`Welcome back, <b>@${esc(state.account.handle)}</b>`);
        });
      });
      return;
    }
    if (!a && signup.step === "profile") {
      const opts = TEAMS.map(t => `<option value="${t.id}" data-swatch="${esc(teamSwatch(t))}">${esc(t.name)}</option>`).join("");
      box.innerHTML = `<div class="acct-wrap"><form class="acct-card" id="fan-form" novalidate>
          <span class="io-tag">Last step</span>
          <h3>Pick your name and team</h3>
          <p class="acct-sub">This is how other fans see you.</p>
          <label>Username<span class="phone-in"><em>@</em><input id="su-handle" maxlength="16" placeholder="kariakoo_kid" autocomplete="username" autocapitalize="none" spellcheck="false" /></span></label>
          <small class="acct-fine" id="su-handle-hint" aria-live="polite"></small>
          <label>Your team<select id="su-team"><option value="">Pick one</option>${opts}</select></label>
          <p class="acct-err" id="su-err" role="alert"></p>
          <button class="btn btn-primary btn-xl" type="submit">Create my Fan ID</button>
        </form>${perksHTML()}</div>`;
      watchHandle($("#su-handle"), $("#su-handle-hint"));
      $("#fan-form").addEventListener("submit", e => {
        e.preventDefault();
        const form = e.currentTarget, handle = cleanHandle($("#su-handle").value), team = $("#su-team").value;
        if (!/^[a-z0-9_.]{3,16}$/.test(handle)) { $("#su-err").textContent = "Username: 3–16 letters, numbers, _ or ."; return; }
        if (!team) { $("#su-err").textContent = "Pick your team."; return; }
        busy(form, async () => {
          applyMe(await api("me", { handle, team })); await loadCards();
          signup = { step: "auth", mode: "login" };
          refreshAll(); renderClubs();
          renderHud(true); toast(`<b>+50 pts</b> · Fan account created`); confetti(90);
        });
      });
      return;
    }
    // Signed in: Fan ID card + stats
    const t = teamById[a.team] || TEAMS[0], lv = levelOf(state.points), next = LEVELS[lv + 1];
    const pct = next ? Math.min(100, (state.points - LEVELS[lv][0]) / (next[0] - LEVELS[lv][0]) * 100) : 100;
    const vouchers = Object.entries(state.vouchers || {});
    const myClubs = state.clubs.map(clubById).filter(Boolean);
    box.innerHTML = `<div class="acct-wrap signed">
      <div class="fan-id" style="--c1:${t.c1};--c2:${t.c2}">
        <div class="fid-top"><span>Mashabiki · Fan ID</span><b>${esc(a.id)}</b></div>
        <div class="fid-main">
          <span class="fid-av">${esc(a.handle[0].toUpperCase())}</span>
          <div><h3>@${esc(a.handle)}</h3><span class="fid-team">${crest(t)} ${esc(t.name)}</span></div>
        </div>
        <div class="fid-level"><span>${LEVELS[lv][1]}</span><i><em style="width:${pct}%"></em></i><small>${next ? fmt(next[0] - state.points) + " pts to " + next[1] : "Top level"}</small></div>
        <div class="fid-foot"><span>Fan since ${shortDate(a.since)}</span><span>${esc(a.phone || "")}</span></div>
      </div>
      <div class="acct-side">
        <div class="pf-stats">
          <span><b>${fmt(state.points)}</b><small>Points</small></span>
          <span><b>#${lastRank || "—"}</b><small>Rank</small></span>
          <span><b>${state.cards.length}</b><small>Cards</small></span>
          <span><b>${myClubs.length}</b><small>Clubs</small></span>
          <span><b>${vouchers.length}</b><small>Offers won</small></span>
          <span><b>${state.clears || 0}</b><small>Challenges</small></span>
        </div>
        <h4 class="pf-h">My clubs</h4>
        <div class="pf-chips">${myClubs.map(c => `<button class="chip" data-room="${c.id}" style="--c1:${c.c1}">${esc(c.name)}</button>`).join("") || `<a class="chip" href="#clubs">Join a club</a>`}</div>
        <h4 class="pf-h">My vouchers</h4>
        <ul class="pf-vouchers">${vouchers.map(([oid, code]) => { const o = OFFERS.find(x => x.id === oid) || {}; return `<li><span>${esc(o.partner || "Partner")}<small>${esc(o.title || "")}</small></span><b>${esc(code)}</b></li>`; }).join("") || `<li class="pf-empty">None yet. <a href="#spend">Unlock an offer →</a></li>`}</ul>
        <button class="link-btn" id="sign-out">Sign out</button>
      </div>
    </div>`;
    $("#sign-out").addEventListener("click", async () => {
      try { await api("auth/logout", {}); } catch (e) { toast(esc(e.message)); return; }
      authGen++;
      signup = { step: "auth", mode: "login" };
      applyMe(null); refreshAll(); renderClubs(); toast("Signed out");
    });
  }
  const perksHTML = () => `<ul class="acct-perks">
      <li><b>🎴</b><span>Your cards and claim numbers, safe on any phone</span></li>
      <li><b>🏆</b><span>Your name on the leaderboard</span></li>
      <li><b>🎟️</b><span>Vouchers you can show at partners</span></li>
      <li><b>💬</b><span>Your @name in clubs and forums</span></li>
    </ul>`;
  $("#profile-body").addEventListener("click", e => { const r = e.target.closest("[data-room]"); if (r) openRoom(r.dataset.room, "chat"); });
  $("#partner-login").addEventListener("click", () => { location.href = "portal.html"; });

  // ---------- Nav: active section + mobile tab bar ----------
  let lastRank = 0;
  const NAV_IDS = ["play", "how", "spend", "packs", "collection", "watch", "clubs", "leaderboard", "profile", "partners", "waitlist"];
  // Phones: five tabs, each a screen that can hold more than one section (shown in this order)
  const GROUPS = {
    play: { t: "Play", ids: ["play"] },
    packs: { t: "Packs & offers", ids: ["packs", "spend"] },
    road: { t: "Road to 2027", ids: ["collection", "watch"] },
    squad: { t: "Squad", ids: ["clubs", "leaderboard"] },
    me: { t: "Me", ids: ["profile", "partners"] },
  };
  const groupOf = id => id && Object.keys(GROUPS).find(k => k === id || GROUPS[k].ids.includes(id));
  function setActive(id) {
    $$(".gamebar [data-tab]").forEach(a => a.classList.toggle("on", a.dataset.tab === "g-" + groupOf(id)));
    // A link can point inside a screen (Partners → its sign-up) and still light up for that screen
    $$("#nav-links a").forEach(a => a.classList.toggle("on", (a.dataset.nav || a.getAttribute("href").slice(1)) === id));
    $$(".tabbar:not(.gamebar) [data-tab]").forEach(a => a.classList.toggle("on", a.dataset.tab === id));
    const inMore = !["play", "spend", "packs", "collection"].includes(id) && id;
    $("#tb-more").classList.toggle("on", !!inMore);
  }
  const navObs = new IntersectionObserver(entries => {
    const vis = entries.filter(e => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
    if (vis) setActive(vis.target.id);
  }, { rootMargin: "-35% 0px -55% 0px", threshold: [0, .25, .5] });
  NAV_IDS.forEach(id => { const el = document.getElementById(id); if (el) navObs.observe(el); });
  function renderTabbar() {
    const unlockable = OFFERS.filter(o => !state.vouchers[o.id] && (o.needs ? hasHosts() : state.credit >= o.cost) && !triedToday(o) && spotsLeft(o)).length;
    const ob = $("#tb-offers"); ob.hidden = !unlockable; ob.textContent = unlockable;
    const bb = $("#tb-binder"); bb.hidden = !state.cards.length; bb.textContent = state.cards.length;
    $("#tb-free").hidden = !freeAvailable();
    $("#gb-free").hidden = $("#title-free").hidden = !freeAvailable();
    const gb = $("#gb-binder"); gb.hidden = !state.cards.length; gb.textContent = state.cards.length;
    $("#tb-rank").textContent = lastRank ? "You're #" + lastRank : "#—";
    $("#tb-clubs").textContent = state.clubs.length ? state.clubs.length + " joined" : "Join yours";
  }
  const sheet = $("#tb-sheet");
  const toggleSheet = open => {
    sheet.classList.toggle("open", open); sheet.setAttribute("aria-hidden", String(!open));
    $("#tb-more").setAttribute("aria-expanded", String(open));
  };
  $("#tb-more").addEventListener("click", () => toggleSheet(!sheet.classList.contains("open")));
  sheet.addEventListener("click", e => { if (e.target.closest("[data-sheet-close], .tb-tile")) toggleSheet(false); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") toggleSheet(false); });
  // Install to the home screen (pwa.js) and share the site with the phone's own share sheet
  $("#tb-install").addEventListener("click", () => window.MashabikiApp && window.MashabikiApp.install());
  $("#tb-share").addEventListener("click", async () => {
    const data = { title: "Mashabiki", text: "Prove you're a super fan: rip packs, play Stadium Rush for your nation and unlock real offers.", url: SITE + "/" };
    try {
      if (navigator.share) await navigator.share(data);
      else { await navigator.clipboard.writeText(data.url); toast("Link copied. Send it to your crew!"); }
    } catch (e) { /* closed the share sheet */ }
  });

  // ---------- Screens: some sections open on their own, the rest stay in the scroll ----------
  // Play, How it works and Waitlist stay on the home scroll. These open as their own screen:
  const SCREENS = { spend: "Offers", packs: "Packs", collection: "My binder", watch: "Player Watch", clubs: "Fan clubs", leaderboard: "Ranks", profile: "Profile", partners: "Partners" };
  let homeY = 0, curScreen = null;
  function showScreen(id, sub) {
    const game = GAME(), grp = game && GROUPS[id];
    if (game) {                                   // the title video only runs while the title screen shows
      const v = $("#hero-reel");
      if (v && !v.dataset.still) { if (id) v.pause(); else v.play().catch(() => {}); }
    }
    if (id && (grp || (!game && SCREENS[id]))) {
      if (!document.body.classList.contains("view-mode")) homeY = window.scrollY;
      document.body.classList.add("view-mode");
      const ids = grp ? grp.ids : [id];
      $$("#top > section, #top > .ticker").forEach(s => {
        const i = ids.indexOf(s.id);
        s.classList.toggle("view-on", i >= 0); s.style.order = i >= 0 ? i : "";
      });
      $("#view-title").textContent = grp ? grp.t : SCREENS[id];
      if (game && grp && id !== curScreen) fx().sound("whoosh");
      curScreen = id;
      setActive(id);
      if (sub) { const el = document.getElementById(sub); if (el) setTimeout(() => el.scrollIntoView({ block: "start" }), 30); }
      else {
        // The browser's own jump to the #hash lands after this and would hide the heading under the bar
        window.scrollTo({ top: 0, behavior: "instant" });
        setTimeout(() => window.scrollTo({ top: 0, behavior: "instant" }), 60);
      }
    } else {
      const was = document.body.classList.contains("view-mode");
      curScreen = null;
      document.body.classList.remove("view-mode");
      $$("#top > .view-on").forEach(s => s.classList.remove("view-on"));
      if (was) window.scrollTo({ top: homeY, behavior: "instant" });
    }
    toggleSheet(false);
  }
  const screenFor = el => {
    const sec = el && el.closest("#top > section[id]"); if (!sec) return null;
    if (GAME()) return groupOf(sec.id) || null;
    return SCREENS[sec.id] ? sec.id : null;
  };
  const firstOf = scr => GAME() ? GROUPS[scr].ids[0] : scr;
  document.addEventListener("click", e => {
    const a = e.target.closest('a[href^="#"]'); if (!a || e.defaultPrevented) return;
    const id = a.getAttribute("href").slice(1);
    if (id === "top" || id === "") {
      if (document.body.classList.contains("view-mode")) { e.preventDefault(); history.pushState(null, "", "#"); showScreen(null); window.scrollTo({ top: 0, behavior: "instant" }); }
      return;
    }
    if (GAME() && GROUPS[id] && !document.getElementById(id)) {   // #road, #squad, #me
      e.preventDefault(); history.pushState(null, "", "#" + id); showScreen(id); return;
    }
    const el = document.getElementById(id); if (!el) return;
    const scr = screenFor(el);
    if (scr) {
      e.preventDefault();
      history.pushState(null, "", "#" + id);
      showScreen(scr, el.id !== firstOf(scr) ? el.id : null);
    } else if (document.body.classList.contains("view-mode")) {
      // a scrolling section: back to the home scroll, then glide there
      e.preventDefault();
      history.pushState(null, "", "#" + id);
      showScreen(null);
      setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
    }
  });
  $("#view-back").addEventListener("click", () => { history.pushState(null, "", "#"); showScreen(null); });
  const routeFromHash = () => {
    const id = location.hash.slice(1), el = id && document.getElementById(id);
    if (GAME() && GROUPS[id] && !el) return showScreen(id);
    const scr = el && screenFor(el);
    showScreen(scr, scr && el.id !== firstOf(scr) ? el.id : null);
  };
  window.addEventListener("popstate", routeFromHash);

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
    const pc = $("#pool-countdown"); if (pc) pc.textContent = str;
    $("#lb-countdown").textContent = str;
  }
  setInterval(tick, 1000); tick();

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
    renderHud(); renderPacks(); renderCollection(); renderTrades(); renderPool(); renderRewards(); renderLeaderboard(); renderSpotRace(); renderPartners(); renderTabbar(); renderProfile();
  }
  // Every tap on a button or link answers with a click and a short buzz (phones)
  document.addEventListener("click", e => { if (e.target.closest("button, a[href], [role=button], label.me-row")) fx().tap(); }, true);
  // Me → App settings
  if (window.MashabikiFX) {
    const F = window.MashabikiFX;
    $("#set-sound").checked = F.settings.sound; $("#set-buzz").checked = F.settings.buzz;
    $("#set-sound").addEventListener("change", e => { F.set("sound", e.target.checked); if (e.target.checked) F.sound("chime"); });
    $("#set-buzz").addEventListener("change", e => { F.set("buzz", e.target.checked); if (e.target.checked) F.buzz(30); });
  } else $("#me-settings").querySelectorAll("label.me-row").forEach(r => r.remove());
  $("#me-install").addEventListener("click", () => window.MashabikiApp && window.MashabikiApp.install());
  $("#me-share").addEventListener("click", () => $("#tb-share").click());
  if (window.MashabikiRadio) {
    const R = window.MashabikiRadio; R.mount($("#radio-slot")); R.mount($("#radio-slot-me"));
    let last = R.on + R.station.id;             // name the station when it changes (the phone header shows no label)
    R.onChange(r => { const k = r.on + r.station.id; if (k !== last && r.on) toast("📻 Mashabiki Radio · " + esc(r.station.name)); last = k; });
  }
  renderHero();
  renderTicker();
  genOffers();
  renderClubs();
  renderPlayers();
  renderThreads();
  startScreen();
  refreshAll();
  routeFromHash();
  loadMe();
  if (state.waitlist) $("#waitlist-form").innerHTML = `<p style="font-weight:700;font-size:18px">✓ You're already on the waitlist.</p>`;
})();
