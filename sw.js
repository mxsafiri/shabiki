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
  return hit || (await fresh) || Response.error();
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
