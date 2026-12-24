/* =========================================================
   Mashabiki roster

   teams   : clubs and national teams for fan clubs and flags
             (colours and flags only, no club/federation logos)
   players : PLAYER WATCH. Real players shown as SAMPLE stat cards.
             They are NOT in packs and NOT for sale. They become
             collectible only once the player/club licenses them.

   Stats are from each player's English Wikipedia infobox, read on
   10 Dec 2026, with the "as of" date Wikipedia gives. For launch,
   switch to an official data feed (league or a licensed provider).

   Photos: CC-licensed images from Wikimedia Commons, credited in
   `photoCredit`. Players without one show a silhouette.
   ========================================================= */
window.SHABIKI_ROSTER = {
  teams: [
    // Ligi Kuu 2026/27 clubs, as fan groups (club colours only; no crests or official kits). Same ids as the games.
    { id: "yanga", name: "Young Africans SC", short: "YANGA", kind: "club", league: "Ligi Kuu", c1: "#0a7d38", c2: "#f6d200" },
    { id: "simba", name: "Simba SC", short: "SIMBA", kind: "club", league: "Ligi Kuu", c1: "#c8102e", c2: "#ffffff" },
    { id: "azam", name: "Azam FC", short: "AZAM", kind: "club", league: "Ligi Kuu", c1: "#0b4ea2", c2: "#6fb6ff" },
    { id: "singida", name: "Singida Black Stars", short: "SINGIDA", kind: "club", league: "Ligi Kuu", c1: "#111111", c2: "#e0b000" },
    { id: "tra", name: "TRA United", short: "TRA", kind: "club", league: "Ligi Kuu", c1: "#0a3a8a", c2: "#ffd400" },
    { id: "jkt", name: "JKT Tanzania", short: "JKT", kind: "club", league: "Ligi Kuu", c1: "#3d5a1e", c2: "#d4c38a" },
    { id: "pamba", name: "Pamba Jiji", short: "PAMBA", kind: "club", league: "Ligi Kuu", c1: "#2a9fd6", c2: "#ffffff" },
    { id: "coastal", name: "Coastal Union", short: "COASTAL", kind: "club", league: "Ligi Kuu", c1: "#7a1020", c2: "#ffffff" },
    { id: "dodoma", name: "Dodoma Jiji", short: "DODOMA", kind: "club", league: "Ligi Kuu", c1: "#1d5fbf", c2: "#ff8a00" },
    { id: "namungo", name: "Namungo FC", short: "NAMUNGO", kind: "club", league: "Ligi Kuu", c1: "#e4232b", c2: "#111111" },
    { id: "mashujaa", name: "Mashujaa FC", short: "MASHUJAA", kind: "club", league: "Ligi Kuu", c1: "#1f8a4c", c2: "#111111" },
    { id: "fountain", name: "Fountain Gate", short: "FOUNTAIN", kind: "club", league: "Ligi Kuu", c1: "#5b2a86", c2: "#ffffff" },
    { id: "mbeya", name: "Mbeya City", short: "MBEYA", kind: "club", league: "Ligi Kuu", c1: "#12704a", c2: "#ffffff" },
    { id: "geita", name: "Geita Gold", short: "GEITA", kind: "club", league: "Ligi Kuu", c1: "#d4a017", c2: "#0b1530" },
    { id: "kagera", name: "Kagera Sugar", short: "KAGERA", kind: "club", league: "Ligi Kuu", c1: "#1aa34a", c2: "#ffe14d" },
    { id: "polisi", name: "Polisi Tanzania", short: "POLISI", kind: "club", league: "Ligi Kuu", c1: "#123a7a", c2: "#9ad0ff" },
    // Nations (Road to AFCON 2027 campaign; the first three are the hosts)
    { id: "tz", name: "Tanzania", short: "TAIFA STARS",    kind: "nation", host: true, c1: "#1e5aa8", c2: "#1eb53a", flag: "linear-gradient(135deg,#1eb53a 0 38%,#fcd116 38% 42%,#000 42% 58%,#fcd116 58% 62%,#00a3dd 62%)" },
    { id: "ke", name: "Kenya",    short: "HARAMBEE STARS", kind: "nation", host: true, c1: "#bb0000", c2: "#006600", flag: "linear-gradient(180deg,#000 0 30%,#fff 30% 34%,#bb0000 34% 66%,#fff 66% 70%,#006600 70%)" },
    { id: "ug", name: "Uganda",   short: "THE CRANES",     kind: "nation", host: true, c1: "#d90000", c2: "#fcdc04", flag: "linear-gradient(180deg,#000 0 17%,#fcdc04 17% 33%,#d90000 33% 50%,#000 50% 67%,#fcdc04 67% 83%,#d90000 83%)" },
    // More African nations
    { id: "ng", name: "Nigeria",     short: "SUPER EAGLES",     kind: "nation", c1: "#008751", c2: "#7ddc9f", flag: "linear-gradient(90deg,#008751 0 33%,#fff 33% 67%,#008751 67%)" },
    { id: "sn", name: "Senegal",     short: "LIONS OF TERANGA", kind: "nation", c1: "#00853f", c2: "#fdef42", flag: "linear-gradient(90deg,#00853f 0 33%,#fdef42 33% 67%,#e31b23 67%)" },
    { id: "ma", name: "Morocco",     short: "ATLAS LIONS",      kind: "nation", c1: "#c1272d", c2: "#ff8a7a", flag: "radial-gradient(circle,#006233 0 18%,#c1272d 19%)" },
    { id: "eg", name: "Egypt",       short: "THE PHARAOHS",     kind: "nation", c1: "#ce1126", c2: "#ff7d7d", flag: "linear-gradient(180deg,#ce1126 0 33%,#fff 33% 67%,#111 67%)" },
    { id: "gh", name: "Ghana",       short: "BLACK STARS",      kind: "nation", c1: "#006b3f", c2: "#fcd116", flag: "linear-gradient(180deg,#ce1126 0 33%,#fcd116 33% 67%,#006b3f 67%)" },
    { id: "za", name: "South Africa", short: "BAFANA BAFANA",    kind: "nation", c1: "#007a4d", c2: "#ffb612", flag: "linear-gradient(180deg,#e03c31 0 33%,#007a4d 33% 67%,#001489 67%)" },
    { id: "cm", name: "Cameroon",    short: "INDOMITABLE LIONS", kind: "nation", c1: "#007a5e", c2: "#fcd116", flag: "linear-gradient(90deg,#007a5e 0 33%,#ce1126 33% 67%,#fcd116 67%)" },
    { id: "ci", name: "Ivory Coast", short: "LES ÉLÉPHANTS",    kind: "nation", c1: "#f77f00", c2: "#ffc27a", flag: "linear-gradient(90deg,#f77f00 0 33%,#fff 33% 67%,#009e60 67%)" },
  ],

  players: [
    { id: "samatta", name: "Mbwana Samatta", nation: "tz", club: "Le Havre", league: "Ligue 1", pos: "ST", num: 25,
      club_stats: { apps: 34, goals: 5, since: 2025, asOf: "18 Oct 2026" },
      intl: { caps: 89, goals: 22, years: "2011–2026" },
      honours: ["CAF Champions League winner, 2015 (TP Mazembe)", "Belgian Pro League champion and Golden Shoe, 2018–19 (Genk)", "First Tanzanian to play and score in the Premier League"],
      wiki: "https://en.wikipedia.org/wiki/Mbwana_Samatta",
      photo: "assets/players/samatta.jpg", photoCredit: { artist: "Werner100359", license: "CC BY-SA 4.0, cropped", page: "https://commons.wikimedia.org/wiki/File:FC_Salzburg_gegen_KRC_Genk_(UEFA_Championsleague_17._September_2019)_11_(cropped).jpg" } },
    { id: "mzize", name: "Clement Mzize", nation: "tz", club: "Young Africans", league: "NBC Premier League", local: "yanga", pos: "FW", num: 24,
      club_stats: { apps: 78, goals: 33, since: 2022 },
      intl: { caps: 10, years: "2023–", asOf: "1 Jul 2025" },
      honours: ["Yanga forward since 2022", "Tanzania international since 2023"],
      wiki: "https://en.wikipedia.org/wiki/Clement_Mzize" },
    { id: "feisal", name: "Feisal Salum", nation: "tz", club: "Azam FC", league: "NBC Premier League", local: "azam", pos: "CAM", num: 6,
      club_stats: { apps: 54, goals: 23, since: 2023 },
      intl: { caps: 60, goals: 5, years: "2018–", asOf: "30 Dec 2025" },
      honours: ["Mapinduzi Cup winner, 2025 (Zanzibar)"],
      wiki: "https://en.wikipedia.org/wiki/Feisal_Salum" },
    { id: "olunga", name: "Michael Olunga", nation: "ke", club: "Al-Arabi", league: "Qatar Stars League", pos: "ST", num: 14,
      club_stats: { apps: 11, goals: 6, since: 2025, asOf: "17 Jan 2026" },
      intl: { caps: 71, goals: 35, years: "2015–", asOf: "17 Nov 2026" },
      honours: ["J.League Player of the Year and top scorer, 2020", "Qatar Stars League top scorer, 2021–22 and 2022–23", "Kenyan Premier League champion, 2014 and 2015 (Gor Mahia)"],
      wiki: "https://en.wikipedia.org/wiki/Michael_Olunga" },
    { id: "okello", name: "Allan Okello", nation: "ug", club: "AS FAR", league: "Botola Pro", pos: "CAM", num: 14,
      club_stats: { apps: 3, goals: 0, since: 2026, asOf: "3 Nov 2026" },
      intl: { caps: 35, goals: 6, years: "2019–", asOf: "8 Sep 2025" },
      honours: ["Uganda Premier League champion and Golden Boot, 2024–25 (Vipers)", "Uganda Cup winner, 2024–25", "FUFA Footballer of the Year, 2019"],
      wiki: "https://en.wikipedia.org/wiki/Allan_Okello",
      photo: "assets/players/okello.jpg", photoCredit: { artist: "Gadlee", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Allan_Jolly_Okello.jpg" } },
    { id: "salah", name: "Mohamed Salah", nation: "eg", club: "Trabzonspor", league: "Süper Lig", pos: "RW", num: 10,
      club_stats: { apps: 14, goals: 10, since: 2026, asOf: "6 Dec 2026" },
      intl: { caps: 124, goals: 70, years: "2011–", asOf: "17 Nov 2026" },
      honours: ["Premier League champion, 2019–20 and 2024–25 (Liverpool)", "UEFA Champions League winner, 2018–19", "AFCON runner-up, 2017 and 2021"],
      wiki: "https://en.wikipedia.org/wiki/Mohamed_Salah",
      photo: "assets/players/salah.jpg", photoCredit: { artist: "Bryan Berlin", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Mohamed_Salah_Argentina_v_Egypt_7_July_2026-163_(cropped).jpg" } },
    { id: "osimhen", name: "Victor Osimhen", nation: "ng", club: "Galatasaray", league: "Süper Lig", pos: "ST", num: 45,
      club_stats: { apps: 29, goals: 23, since: 2025, asOf: "30 Oct 2026" },
      intl: { caps: 51, goals: 35, years: "2017–", asOf: "14 Jan 2026" },
      honours: ["Serie A champion, 2022–23 (Napoli)", "Süper Lig champion, 2024–25 and 2025–26", "FIFA U-17 World Cup winner and Golden Boot, 2015"],
      wiki: "https://en.wikipedia.org/wiki/Victor_Osimhen",
      photo: "assets/players/osimhen.jpg", photoCredit: { artist: "Fédération Guinéenne Football", license: "Public domain", page: "https://commons.wikimedia.org/wiki/File:Victor-osimhen-nigeria-2024-3-4.jpg" } },
    { id: "hakimi", name: "Achraf Hakimi", nation: "ma", club: "Paris Saint-Germain", league: "Ligue 1", pos: "RB", num: 2,
      club_stats: { apps: 138, goals: 22, since: 2021, asOf: "25 Nov 2026" },
      intl: { caps: 105, goals: 14, years: "2016–", asOf: "17 Nov 2026" },
      honours: ["UEFA Champions League winner, 2017–18, 2024–25 and 2025–26", "Ligue 1 champion ×5, 2021–22 to 2025–26", "AFCON runner-up, 2025"],
      wiki: "https://en.wikipedia.org/wiki/Achraf_Hakimi",
      photo: "assets/players/hakimi.jpg", photoCredit: { artist: "Bryan Berlin", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Achraf_Hakimi_Morocco_v_Norway_7_June_2026-32.jpg" } },
    { id: "mane", name: "Sadio Mané", nation: "sn", club: "Al-Nassr", league: "Saudi Pro League", pos: "LW", num: 10,
      club_stats: { apps: 102, goals: 40, since: 2023, asOf: "4 Dec 2026" },
      intl: { caps: 134, goals: 56, years: "2012–", asOf: "1 Jul 2026" },
      honours: ["AFCON winner, 2021 and 2025", "UEFA Champions League winner, 2018–19 (Liverpool)", "Premier League champion, 2019–20"],
      wiki: "https://en.wikipedia.org/wiki/Sadio_Man%C3%A9",
      photo: "assets/players/mane.jpg", photoCredit: { artist: "Bryan Berlin", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Sadio_Mane_France_v_Senegal_16_June_2026-450.jpg" } },
    { id: "kudus", name: "Mohammed Kudus", nation: "gh", club: "Tottenham Hotspur", league: "Premier League", pos: "RW", num: 20,
      club_stats: { apps: 32, goals: 3, since: 2025, asOf: "7 Dec 2026" },
      intl: { caps: 46, goals: 13, years: "2019–", asOf: "12 Oct 2025" },
      honours: ["Eredivisie champion, 2020–21 and 2021–22 (Ajax)", "Ghana Footballer of the Year, 2023", "UEFA Europa League Goal of the Season, 2023–24"],
      wiki: "https://en.wikipedia.org/wiki/Mohammed_Kudus",
      photo: "assets/players/kudus.jpg", photoCredit: { artist: "Egghead06", license: "CC BY 4.0, cropped", page: "https://commons.wikimedia.org/wiki/File:Mohammed_Kudus_of_West_Ham_United.jpeg" } },
  ],
};
