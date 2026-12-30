// Mashabiki service worker: makes the site installable and fast on phones.
// Pages, scripts and styles: network first (always the latest), cached copy when offline or slow.
// Images, 3D models and fonts: served from the cache at once and refreshed in the background.
// The API is never cached (scores, rewards and sign-in always go to the server).
const VERSION = "__BUILD__";
const CORE = `mashabiki-core-${VERSION}`, ASSETS = "mashabiki-assets-v1", FONTS = "mashabiki-fonts-v1";
const PRECACHE = [
  "/", "/styles.css", "/app.js", "/radio.js", "/fx.js", "/roster.js", "/pwa.js", "/manifest.webmanifest", "/offline.html",
  "/games/stadium-rush/", "/games/stadium-rush/game.css", "/games/stadium-rush/game.js",
  "/games/penalty/", "/games/penalty/game.css", "/games/penalty/game.js",
  "/games/match/", "/games/match/game.css", "/games/match/game.js",
  "/postcards/", "/postcards/postcards.css", "/postcards/postcards.js", "/postcards/places.js", "/postcards/story.js", "/vendor/qrcode.js", "/artifacts.js",
  "/assets/icons/icon-192.png", "/assets/icons/apple-touch-icon.png",
];

// Everything the three games need to play with no signal. Saved when a fan first opens a game
// (the game page asks for it), not on every site visit, so the 4 MB only costs data for players.
const GAME_FILES = [
  "/assets/rush/player.glb", "/assets/rush/defender.glb", "/assets/rush/anims.glb",
  "/assets/rush/tex/pitch_grass.jpg", "/assets/rush/tex/pitch_normal.jpg", "/assets/rush/tex/pitch_rough.jpg",
];
const GAME_FONTS = "https://fonts.googleapis.com/css2?family=Unbounded:wght@600..900&family=Inter:wght@400;500;600;700;800&display=swap";

async function saveForOffline() {
  const assets = await caches.open(ASSETS), fonts = await caches.open(FONTS);
  const missing = [];
  for (const u of GAME_FILES) if (!(await assets.match(u))) missing.push(u);
  await Promise.all(missing.map((u) => fetch(u).then((r) => r.ok && assets.put(u, r)).catch(() => {})));
  try {
    let css = await fonts.match(GAME_FONTS);
    if (!css) { const r = await fetch(GAME_FONTS); if (!r.ok) return; await fonts.put(GAME_FONTS, r.clone()); css = r; }
    const urls = [...(await css.clone().text()).matchAll(/url\((https:[^)]+)\)/g)].map((m) => m[1]);
    await Promise.all(urls.map(async (u) => { if (!(await fonts.match(u))) { const r = await fetch(u); if (r.ok) await fonts.put(u, r); } }));
  } catch { /* fonts fall back to system ones */ }
}

self.addEventListener("message", (e) => {
  if (e.data === "save-games") e.waitUntil(saveForOffline().then(() => e.source && e.source.postMessage("games-saved")));
});

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CORE).then((c) => c.addAll(PRECACHE.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("mashabiki-core-") && k !== CORE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

function timeout(ms) { return new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms)); }

async function networkFirst(req, { nav = false } = {}) {
  const cache = await caches.open(CORE);
  try {
    const res = await Promise.race([fetch(req), timeout(nav ? 6000 : 8000)]);
    if (res && res.ok && res.type === "basic") cache.put(req, res.clone());
    return res;
  } catch {
    const hit = await cache.match(req, { ignoreSearch: nav }) || (nav && await cache.match("/"));
    if (hit) return hit;
    if (nav) return (await cache.match("/offline.html")) || Response.error();
    return Response.error();
  }
}

async function staleWhileRevalidate(req, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(req);
  const fresh = fetch(req).then((res) => { if (res && (res.ok || res.type === "opaque") && res.status !== 206) cache.put(req, res.clone()); return res; }).catch(() => null);
  return hit || (await fresh) || (await caches.match(req)) || Response.error();
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || req.headers.has("range")) return;          // video seeks go straight to the network
  const url = new URL(req.url);
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") { e.respondWith(staleWhileRevalidate(req, FONTS)); return; }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;                          // never cache the API
  if (req.mode === "navigate") { e.respondWith(networkFirst(req, { nav: true })); return; }
  if (/\.(js|mjs|css|webmanifest|json|html)$/.test(url.pathname)) { e.respondWith(networkFirst(req)); return; }
  if (/\.(png|jpe?g|webp|avif|svg|glb|gltf|bin|ktx2|woff2?|mp3|ogg|wav)$/.test(url.pathname)) e.respondWith(staleWhileRevalidate(req, ASSETS));
});
