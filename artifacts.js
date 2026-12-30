/* =========================================================
   Road to 2027 · Pamoja Series: tradeable Mashabiki artifacts.
   Original artwork of national symbols (no club, federation or
   tournament logos). These are what fans collect, trade and claim.
   ========================================================= */
(() => {
  // Beadwork ring: alternating coloured dots around a circle
  const beads = (cx, cy, r, n, colors, size = 3.2) => {
    let s = "";
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      s += `<circle cx="${(cx + r * Math.cos(a)).toFixed(1)}" cy="${(cy + r * Math.sin(a)).toFixed(1)}" r="${size}" fill="${colors[i % colors.length]}"/>`;
    }
    return s;
  };
  // Sunburst rays behind the subject
  const rays = (cx, cy, n, colors, r = 160) => {
    let s = "";
    for (let i = 0; i < n; i++) {
      const a1 = (i / n) * Math.PI * 2, a2 = ((i + .5) / n) * Math.PI * 2;
      s += `<path d="M${cx} ${cy} L${(cx + r * Math.cos(a1)).toFixed(1)} ${(cy + r * Math.sin(a1)).toFixed(1)} L${(cx + r * Math.cos(a2)).toFixed(1)} ${(cy + r * Math.sin(a2)).toFixed(1)}Z" fill="${colors[i % colors.length]}"/>`;
    }
    return s;
  };
  // Beaded lion mane: a star of triangles in the nation's colours
  const mane = (colors) => {
    let s = "";
    const n = 18;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2, b = ((i + 1) / n) * Math.PI * 2 - Math.PI / 2, m = (a + b) / 2;
      const p = (ang, r) => `${(100 + r * Math.cos(ang)).toFixed(1)} ${(104 + r * Math.sin(ang)).toFixed(1)}`;
      s += `<path d="M${p(a, 44)} L${p(m, 84)} L${p(b, 44)}Z" fill="${colors[i % colors.length]}" stroke="#141414" stroke-width="1.5"/>`;
      s += `<circle cx="${(100 + 62 * Math.cos(m)).toFixed(1)}" cy="${(104 + 62 * Math.sin(m)).toFixed(1)}" r="2.6" fill="#f3ead8"/>`;
    }
    return s;
  };

  const ART = {
    lion: (c) => `
      ${mane(c.mane)}
      <circle cx="74" cy="62" r="11" fill="#d9902f" stroke="#141414" stroke-width="2"/><circle cx="126" cy="62" r="11" fill="#d9902f" stroke="#141414" stroke-width="2"/>
      <path d="M100 50 L132 66 L140 104 L122 142 L100 152 L78 142 L60 104 L68 66Z" fill="#e8a33a" stroke="#141414" stroke-width="2.5"/>
      <path d="M100 50 L112 70 L100 96 L88 70Z" fill="#f3c46a"/>
      <path d="M78 92 L92 96 L80 102Z M122 92 L108 96 L120 102Z" fill="#141414"/>
      <path d="M90 112 L110 112 L100 124Z" fill="#141414"/>
      <circle cx="91" cy="130" r="10" fill="#f3ead8" stroke="#141414" stroke-width="1.5"/><circle cx="109" cy="130" r="10" fill="#f3ead8" stroke="#141414" stroke-width="1.5"/>
      <path d="M100 124 L100 136 M92 142 Q100 148 108 142" stroke="#141414" stroke-width="2" fill="none"/>
      <path d="M82 72 L88 78 L82 84 M118 72 L112 78 L118 84" stroke="${c.accent}" stroke-width="3" fill="none"/>`,

    giraffe: (c) => `
      <circle cx="78" cy="78" r="30" fill="#ffd23f"/>
      <path d="M0 178 L62 104 L80 118 L104 92 L200 178Z" fill="#1e3a5f"/>
      <path d="M52 116 L62 104 L80 118 L104 92 L122 112 L108 108 L96 116 L82 112 L70 122 L62 114Z" fill="#f3ead8"/>
      <path d="M0 178 L200 178 L200 200 L0 200Z" fill="${c.ground}"/>
      <g stroke="#141414" stroke-width="2">
        <path d="M132 178 L134 146 M142 178 L142 148 M162 178 L162 146 M172 178 L170 144" />
        <path d="M128 148 L176 146 L178 128 L134 126Z" fill="#e0a040"/>
        <path d="M160 130 L172 132 L156 50 L147 52Z" fill="#e0a040"/>
        <path d="M144 46 L162 42 L172 52 L156 58Z" fill="#e0a040"/>
        <path d="M150 44 L148 34 M158 42 L158 32" />
      </g>
      <g fill="#8a4a1a"><circle cx="142" cy="136" r="4"/><circle cx="156" cy="134" r="5"/><circle cx="168" cy="138" r="3.5"/><circle cx="156" cy="90" r="3"/><circle cx="160" cy="110" r="3.5"/><circle cx="153" cy="70" r="2.5"/></g>`,

    crane: (c) => `
      <circle cx="100" cy="100" r="74" fill="${c.disc}" stroke="#141414" stroke-width="2"/>
      <g stroke="#141414" stroke-width="2">
        <path d="M122 160 L118 196 M134 160 L140 196" />
        <path d="M60 150 L104 118 L154 128 L146 164 L96 170Z" fill="#9aa3a8"/>
        <path d="M70 150 L104 128 L150 134" fill="none" stroke="#f3ead8" stroke-width="3"/>
        <path d="M60 150 L40 170 L76 160Z" fill="#141414"/>
        <path d="M104 120 L116 64 L128 66 L120 124Z" fill="#9aa3a8"/>
        <circle cx="122" cy="58" r="13" fill="#141414"/>
        <path d="M132 54 L160 62 L132 64Z" fill="#6b7378"/>
      </g>
      <ellipse cx="124" cy="62" rx="6" ry="4" fill="#f3ead8"/>
      <circle cx="120" cy="76" r="4" fill="#d21034"/>
      <g fill="#ffd23f" stroke="#141414" stroke-width="1">${[...Array(9)].map((_, i) => {
        const a = (-150 + i * 15) * Math.PI / 180;
        return `<path d="M120 48 L${(120 + 34 * Math.cos(a)).toFixed(1)} ${(48 + 34 * Math.sin(a)).toFixed(1)} L${(120 + 34 * Math.cos(a + .08)).toFixed(1)} ${(48 + 34 * Math.sin(a + .08)).toFixed(1)}Z"/>`;
      }).join("")}</g>`,

    eagle: (c) => `
      <g stroke="#141414" stroke-width="2">
        <path d="M90 92 L24 54 L34 76 L14 82 L34 96 L20 108 L46 112 L30 124 L90 124Z" fill="${c.wing}"/>
        <path d="M110 92 L176 54 L166 76 L186 82 L166 96 L180 108 L154 112 L170 124 L110 124Z" fill="${c.wing}"/>
        <path d="M46 84 L88 100 M40 104 L88 112" stroke="#f3ead8" stroke-width="2.5"/>
        <path d="M154 84 L112 100 M160 104 L112 112" stroke="#f3ead8" stroke-width="2.5"/>
        <path d="M88 84 L112 84 L116 140 L100 160 L84 140Z" fill="${c.body}"/>
        <path d="M86 160 L100 186 L114 160 L100 168Z" fill="${c.wing}"/>
        <circle cx="100" cy="72" r="15" fill="#f3ead8"/>
        <path d="M108 70 L124 76 L108 82Z" fill="#ffd23f"/>
      </g>
      <circle cx="104" cy="69" r="2.5" fill="#141414"/>`,

    elephant: (c) => `
      <g stroke="#141414" stroke-width="2.5">
        <ellipse cx="56" cy="94" rx="36" ry="44" fill="${c.ear}"/>
        <ellipse cx="144" cy="94" rx="36" ry="44" fill="${c.ear}"/>
        <path d="M68 66 Q100 40 132 66 L134 104 Q126 124 114 128 L114 168 Q114 186 98 186 Q88 186 88 176 L94 176 Q96 172 100 172 L100 128 Q80 124 68 104Z" fill="#8f979c"/>
        <path d="M86 122 Q70 140 76 160" fill="none" stroke="#f3ead8" stroke-width="7"/>
        <path d="M114 122 Q130 140 124 160" fill="none" stroke="#f3ead8" stroke-width="7"/>
      </g>
      <circle cx="84" cy="92" r="4" fill="#141414"/><circle cx="116" cy="92" r="4" fill="#141414"/>
      <path d="M90 62 L100 72 L110 62" stroke="${c.accent}" stroke-width="4" fill="none"/>`,

    pyramids: (c) => `
      <circle cx="140" cy="60" r="26" fill="#ffd23f" stroke="#141414" stroke-width="2"/>
      <path d="M104 60 L176 60" stroke="#141414" stroke-width="2"/>
      <g stroke="#141414" stroke-width="2.5">
        <path d="M10 176 L70 84 L130 176Z" fill="#e3b866"/><path d="M70 84 L130 176 L92 176Z" fill="#b98a3e"/>
        <path d="M96 176 L144 106 L192 176Z" fill="#e3b866"/><path d="M144 106 L192 176 L160 176Z" fill="#b98a3e"/>
      </g>
      <path d="M0 176 L200 176 L200 200 L0 200Z" fill="${c.ground}"/>
      <g stroke="#7a5a24" stroke-width="1.2" opacity=".6"><path d="M40 130 L100 130 M28 150 L112 150 M120 140 L168 140 M112 160 L178 160"/></g>`,

    star: (c) => {
      const pts = [...Array(10)].map((_, i) => {
        const r = i % 2 ? 30 : 74, a = -Math.PI / 2 + i * Math.PI / 5;
        return `${(100 + r * Math.cos(a)).toFixed(1)},${(104 + r * Math.sin(a)).toFixed(1)}`;
      }).join(" ");
      return `<circle cx="100" cy="104" r="84" fill="none" stroke="#141414" stroke-width="2"/>
        ${beads(100, 104, 84, 36, c.mane, 3.6)}
        <polygon points="${pts}" fill="#141414" stroke="#f3ead8" stroke-width="3"/>`;
    },

    shield: (c) => `
      <path d="M100 10 C156 56 156 150 100 196 C44 150 44 56 100 10Z" fill="#f3ead8" stroke="#141414" stroke-width="3"/>
      <clipPath id="shclip"><path d="M100 16 C150 58 150 148 100 190 C50 148 50 58 100 16Z"/></clipPath>
      <g clip-path="url(#shclip)">${rays(100, 104, 12, ["#bb0000", "#141414", "#1eb53a", "#fcd116", "#00a3dd", "#d21034"], 120)}</g>
      <path d="M100 16 C150 58 150 148 100 190 C50 148 50 58 100 16Z" fill="none" stroke="#f3ead8" stroke-width="5"/>
      <circle cx="100" cy="104" r="34" fill="#f3ead8" stroke="#141414" stroke-width="3"/>
      <path d="M100 86 L116 98 L110 118 L90 118 L84 98Z" fill="#141414"/>
      <path d="M100 86 L100 70 M116 98 L131 92 M110 118 L120 131 M90 118 L80 131 M84 98 L69 92" stroke="#141414" stroke-width="3"/>
      ${beads(100, 104, 46, 24, ["#f3ead8", "#141414"], 2.6)}`,
  };

  const ARTIFACTS = [
    { id: "ke-lion", img: "assets/artifacts/ke-lion.jpg",   nation: "Kenya",    code: "KE", host: true, title: "Simba wa Harambee", art: "lion",
      bg: ["#141414", "#bb0000", "#006600"], palette: { mane: ["#141414", "#bb0000", "#006600", "#f3ead8"], accent: "#bb0000" }, ink: "#bb0000",
      lore: "Two lions guard Kenya's coat of arms. This one carries the Harambee spirit: all pull together." },
    { id: "tz-twiga", img: "assets/artifacts/tz-twiga.jpg",  nation: "Tanzania", code: "TZ", host: true, title: "Twiga wa Kilimanjaro", art: "giraffe",
      bg: ["#1eb53a", "#00a3dd", "#fcd116"], palette: { ground: "#1eb53a" }, ink: "#1e7a3a",
      lore: "The giraffe is Tanzania's national animal, standing tall beneath Kilimanjaro, the roof of Africa." },
    { id: "ug-crane", img: "assets/artifacts/ug-crane.jpg",  nation: "Uganda",   code: "UG", host: true, title: "The Crested Crane", art: "crane",
      bg: ["#141414", "#fcdc04", "#d90000"], palette: { disc: "#fcdc04" }, ink: "#d90000",
      lore: "The grey crowned crane stands on Uganda's flag and gives the national team its name: the Cranes." },
    { id: "ng-eagle", img: "assets/artifacts/ng-eagle.jpg",  nation: "Nigeria",  code: "NG", title: "Super Eagle", art: "eagle",
      bg: ["#008751", "#f3ead8"], palette: { wing: "#008751", body: "#0b5d3b" }, ink: "#008751",
      lore: "An eagle crowns Nigeria's coat of arms: strength on the wing for the Super Eagles." },
    { id: "sn-lion", img: "assets/artifacts/sn-lion.jpg",   nation: "Senegal",  code: "SN", title: "Lion of Teranga", art: "lion",
      bg: ["#00853f", "#fdef42", "#e31b23"], palette: { mane: ["#00853f", "#fdef42", "#e31b23"], accent: "#00853f" }, ink: "#00853f",
      lore: "Teranga means hospitality in Wolof: a warm welcome, and a lion's roar on match day." },
    { id: "ma-lion",   nation: "Morocco",  code: "MA", title: "Atlas Lion", art: "lion",
      bg: ["#c1272d", "#006233"], palette: { mane: ["#c1272d", "#8f1d22", "#006233"], accent: "#006233" }, ink: "#c1272d",
      lore: "Named for the Atlas mountains, the lion is the emblem of Morocco's national team." },
    { id: "ci-tembo",  nation: "Ivory Coast", code: "CI", title: "The Elephant", art: "elephant",
      bg: ["#f77f00", "#f3ead8", "#009e60"], palette: { ear: "#f77f00", accent: "#009e60" }, ink: "#e06f00",
      lore: "Côte d'Ivoire's team are Les Éléphants: big, patient and impossible to move." },
    { id: "eg-ahram",  nation: "Egypt",    code: "EG", title: "The Pyramids", art: "pyramids",
      bg: ["#ce1126", "#f3ead8", "#141414"], palette: { ground: "#c9a35a" }, ink: "#ce1126",
      lore: "Built to outlast every era: the monuments behind the nickname of the Pharaohs." },
    { id: "gh-star",   nation: "Ghana",    code: "GH", title: "Black Star", art: "star",
      bg: ["#ce1126", "#fcd116", "#006b3f"], palette: { mane: ["#ce1126", "#fcd116", "#006b3f"] }, ink: "#006b3f",
      lore: "The black star at the heart of Ghana's flag, and of the Black Stars' shirts." },
    { id: "pamoja",    nation: "Kenya · Tanzania · Uganda", code: "EA", host: true, special: true, title: "Pamoja Shield", art: "shield",
      bg: ["#141414", "#1eb53a", "#fcd116"], palette: {}, ink: "#141414",
      lore: "Pamoja means together. One shield, three host nations, one road to 2027." },
    // Ligi Kuu set: one card per club, showing its home town (photos from Wikimedia Commons; no crests or club marks)
    { id: "lk-yanga", club: "yanga", img: "assets/places/dar-harbour.jpg", nation: "Tanzania", code: "TZ", title: "Young Africans", place: "Dar es Salaam harbour", art: "shield",
      bg: ["#0a7d38", "#f6d200", "#0a7d38"], palette: {}, ink: "#0a7d38", lore: "Jangwani to the world: the green and yellow of Dar es Salaam." },
    { id: "lk-simba", club: "simba", img: "assets/places/dar-city.jpg", nation: "Tanzania", code: "TZ", title: "Simba", place: "Dar es Salaam", art: "shield",
      bg: ["#c8102e", "#ffffff", "#c8102e"], palette: {}, ink: "#c8102e", lore: "Msimbazi pride: the red and white roar of the city." },
    { id: "lk-azam", focus: "30% 50%", club: "azam", img: "assets/places/kigamboni.jpg", nation: "Tanzania", code: "TZ", title: "Azam", place: "Kigamboni", art: "shield",
      bg: ["#0b4ea2", "#6fb6ff", "#0b4ea2"], palette: {}, ink: "#0b4ea2", lore: "Chamazi's club, chasing the big two every season." },
    { id: "lk-singida", club: "singida", img: "assets/places/singida.jpg", nation: "Tanzania", code: "TZ", title: "Singida Black Stars", place: "Singida", art: "shield",
      bg: ["#111111", "#e0b000", "#111111"], palette: {}, ink: "#9a7800", lore: "Black and gold from the centre of the country." },
    { id: "lk-tra", focus: "45% 50%", club: "tra", img: "assets/places/tabora.jpg", nation: "Tanzania", code: "TZ", title: "TRA United", place: "Tabora", art: "shield",
      bg: ["#0a3a8a", "#ffd400", "#0a3a8a"], palette: {}, ink: "#0a3a8a", lore: "Western Tanzania's side, built on old roads and new ambition." },
    { id: "lk-jkt", club: "jkt", img: "assets/places/baobab.jpg", nation: "Tanzania", code: "TZ", title: "JKT Tanzania", place: "Baobab country", art: "shield",
      bg: ["#3d5a1e", "#d4c38a", "#3d5a1e"], palette: {}, ink: "#3d5a1e", lore: "Discipline and strength, like the baobab that never falls." },
    { id: "lk-pamba", focus: "70% 50%", club: "pamba", img: "assets/places/mwanza.jpg", nation: "Tanzania", code: "TZ", title: "Pamba Jiji", place: "Mwanza", art: "shield",
      bg: ["#2a9fd6", "#ffffff", "#2a9fd6"], palette: {}, ink: "#1f7fb0", lore: "The cotton club from Rock City on the lake." },
    { id: "lk-coastal", club: "coastal", img: "assets/places/tanga.jpg", nation: "Tanzania", code: "TZ", title: "Coastal Union", place: "Tanga", art: "shield",
      bg: ["#7a1020", "#ffffff", "#7a1020"], palette: {}, ink: "#7a1020", lore: "Wagosi wa Kaya: old football history from the coast." },
    { id: "lk-dodoma", focus: "72% 50%", club: "dodoma", img: "assets/places/dodoma.jpg", nation: "Tanzania", code: "TZ", title: "Dodoma Jiji", place: "Dodoma", art: "shield",
      bg: ["#1d5fbf", "#ff8a00", "#1d5fbf"], palette: {}, ink: "#1d5fbf", lore: "The capital's club, at the heart of the nation." },
    { id: "lk-namungo", club: "namungo", img: "assets/places/lindi.jpg", nation: "Tanzania", code: "TZ", title: "Namungo", place: "Lindi", art: "shield",
      bg: ["#e4232b", "#111111", "#e4232b"], palette: {}, ink: "#c41e25", lore: "From Ruangwa in the south, a club that climbed fast." },
    { id: "lk-mashujaa", focus: "50% 88%", club: "mashujaa", img: "assets/places/kigoma.jpg", nation: "Tanzania", code: "TZ", title: "Mashujaa", place: "Kigoma", art: "shield",
      bg: ["#1f8a4c", "#111111", "#1f8a4c"], palette: {}, ink: "#1f8a4c", lore: "Mashujaa means heroes: the west's pride on the lake." },
    { id: "lk-fountain", club: "fountain", img: "assets/places/babati.jpg", nation: "Tanzania", code: "TZ", title: "Fountain Gate", place: "Babati", art: "shield",
      bg: ["#5b2a86", "#ffffff", "#5b2a86"], palette: {}, ink: "#5b2a86", lore: "Purple from the Manyara highlands." },
    { id: "lk-mbeya", club: "mbeya", img: "assets/places/mbeya.jpg", nation: "Tanzania", code: "TZ", title: "Mbeya City", place: "Mbeya", art: "shield",
      bg: ["#12704a", "#ffffff", "#12704a"], palette: {}, ink: "#12704a", lore: "Highland football from the green south." },
    { id: "lk-geita", club: "geita", img: "assets/places/geita.jpg", nation: "Tanzania", code: "TZ", title: "Geita Gold", place: "Geita", art: "shield",
      bg: ["#d4a017", "#0b1530", "#d4a017"], palette: {}, ink: "#a87c0a", lore: "Gold from the ground, gold on the shirt." },
    { id: "lk-kagera", club: "kagera", img: "assets/places/bukoba.jpg", nation: "Tanzania", code: "TZ", title: "Kagera Sugar", place: "Bukoba", art: "shield",
      bg: ["#1aa34a", "#ffe14d", "#1aa34a"], palette: {}, ink: "#14823b", lore: "Sweet football from the far north-west." },
    { id: "lk-polisi", focus: "25% 50%", club: "polisi", img: "assets/places/moshi.jpg", nation: "Tanzania", code: "TZ", title: "Polisi Tanzania", place: "Moshi", art: "shield",
      bg: ["#123a7a", "#9ad0ff", "#123a7a"], palette: {}, ink: "#123a7a", lore: "From the slopes of Kilimanjaro." },
  ];

  function artSVG(a) {
    return `<svg viewBox="0 0 200 200" class="art-svg" aria-hidden="true">
      ${a.art === "shield" ? "" : `<g opacity=".9">${rays(100, 104, 16, a.bg, 170)}</g>`}
      ${ART[a.art](a.palette)}
    </svg>`;
  }

  window.SHABIKI_ARTIFACTS = { list: ARTIFACTS, artSVG };
})();
