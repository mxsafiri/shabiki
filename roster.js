/* =========================================================
   Shabiki roster: edit this file to change teams and players.

   PHOTOS: put a licensed photo in assets/players/ and set `photo`,
   e.g. photo: "assets/players/p1.jpg". A portrait cut-out (PNG with a
   transparent background, about 800×1000) looks best. Players without
   a photo show a silhouette placeholder.

   Player names below are PLACEHOLDERS. Use real players only once
   you hold the image and name rights (club, league, federation or
   the players' agents).
   ========================================================= */
window.SHABIKI_ROSTER = {
  teams: [
    // Local league clubs
    { id: "yanga", name: "Young Africans SC", short: "YANGA", kind: "club", league: "NBC Premier League", city: "Dar es Salaam", c1: "#0a7d38", c2: "#f6d200", members: 18420 },
    { id: "simba", name: "Simba SC",          short: "SIMBA", kind: "club", league: "NBC Premier League", city: "Dar es Salaam", c1: "#c8102e", c2: "#ff8a8a", members: 17960 },
    { id: "azam",  name: "Azam FC",           short: "AZAM",  kind: "club", league: "NBC Premier League", city: "Dar es Salaam", c1: "#0b4ea2", c2: "#6fb6ff", members: 6240 },
    // African national teams (flag colours, no federation logos)
    { id: "tz", name: "Tanzania",    short: "TAIFA STARS",   kind: "nation", league: "CAF", city: "Tanzania",    c1: "#1e5aa8", c2: "#1eb53a", flag: "linear-gradient(135deg,#1eb53a 0 38%,#fcd116 38% 42%,#000 42% 58%,#fcd116 58% 62%,#00a3dd 62%)", members: 21300 },
    { id: "ng", name: "Nigeria",     short: "SUPER EAGLES",  kind: "nation", league: "CAF", city: "Nigeria",     c1: "#008751", c2: "#7ddc9f", flag: "linear-gradient(90deg,#008751 0 33%,#fff 33% 67%,#008751 67%)", members: 9800 },
    { id: "sn", name: "Senegal",     short: "LIONS OF TERANGA", kind: "nation", league: "CAF", city: "Senegal",  c1: "#00853f", c2: "#fdef42", flag: "linear-gradient(90deg,#00853f 0 33%,#fdef42 33% 67%,#e31b23 67%)", members: 7400 },
    { id: "ma", name: "Morocco",     short: "ATLAS LIONS",   kind: "nation", league: "CAF", city: "Morocco",     c1: "#c1272d", c2: "#ff8a7a", flag: "radial-gradient(circle,#006233 0 18%,#c1272d 19%)", members: 8900 },
    { id: "ci", name: "Ivory Coast", short: "LES ÉLÉPHANTS", kind: "nation", league: "CAF", city: "Côte d'Ivoire", c1: "#f77f00", c2: "#ffc27a", flag: "linear-gradient(90deg,#f77f00 0 33%,#fff 33% 67%,#009e60 67%)", members: 6100 },
    { id: "eg", name: "Egypt",       short: "THE PHARAOHS",  kind: "nation", league: "CAF", city: "Egypt",       c1: "#ce1126", c2: "#ff7d7d", flag: "linear-gradient(180deg,#ce1126 0 33%,#fff 33% 67%,#111 67%)", members: 7700 },
  ],

  // Keep ids stable: fans' saved cards point at them.
  players: [
    { id: "p1",  name: "Baraka Mwinyi",   team: "yanga", pos: "ST",  num: 9,  fact: "Scored in 7 straight derbies." },
    { id: "p2",  name: "Juma Kassim",     team: "yanga", pos: "CAM", num: 8,  fact: "Most assists of the season." },
    { id: "p3",  name: "Hamisi Selemani", team: "yanga", pos: "GK",  num: 1,  fact: "14 clean sheets and counting." },
    { id: "p4",  name: "Abdul Mrisho",    team: "simba", pos: "ST",  num: 11, fact: "Fastest hat-trick in league history." },
    { id: "p5",  name: "Saidi Lukumay",   team: "simba", pos: "CB",  num: 4,  fact: "Has never been sent off." },
    { id: "p6",  name: "Rashidi Ally",    team: "simba", pos: "CM",  num: 10, fact: "Free-kick specialist." },
    { id: "p7",  name: "Faraji Bakari",   team: "azam",  pos: "RW",  num: 7,  fact: "Grew up playing beach football." },
    { id: "p8",  name: "Zawadi Nassor",   team: "tz",    pos: "CM",  num: 6,  fact: "Ran 13km in a single match." },
    { id: "p9",  name: "Emmanuel Lyimo",  team: "tz",    pos: "CB",  num: 5,  fact: "Captain at just 21 years old." },
    { id: "p10", name: "Chidi Okafor",    team: "ng",    pos: "ST",  num: 19, fact: "Scored from his own half." },
    { id: "p11", name: "Pape Mbengue",    team: "sn",    pos: "GK",  num: 16, fact: "Saved 5 penalties this season." },
    { id: "p12", name: "Youssef Amrani",  team: "ma",    pos: "CM",  num: 14, fact: "Fan vote: Player of the Month." },
    { id: "p13", name: "Koffi Yao",       team: "ci",    pos: "LW",  num: 21, fact: "Top scorer in qualifying." },
    { id: "p14", name: "Karim Fathy",     team: "eg",    pos: "RB",  num: 3,  fact: "Ran the length of the pitch to score." },
  ],
};
