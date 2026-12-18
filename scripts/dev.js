// Local dev server: static files + /api/* routed to api/**/*.js like Vercel does.
//   npm run dev  → http://localhost:3000
require("./env");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".mp4": "video/mp4", ".webp": "image/webp", ".webmanifest": "application/manifest+json", ".glb": "model/gltf-binary" };
const port = Number(process.env.PORT || 3000);

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname.startsWith("/api/")) {
    const rel = url.pathname.slice(1).replace(/\/$/, "");
    if (rel.split("/").some(s => s.startsWith("_") || s.startsWith("."))) { res.statusCode = 404; return res.end(); }
    let file = [path.join(root, rel + ".js"), path.join(root, rel, "index.js")].find(f => fs.existsSync(f));
    if (!file) {                                       // dynamic segment, like api/rush/[action].js
      const dir = path.join(root, path.dirname(rel));
      const dyn = fs.existsSync(dir) && fs.readdirSync(dir).find(f => /^\[[a-z]+\]\.js$/.test(f));
      if (dyn) file = path.join(dir, dyn);
    }
    if (!file) { res.statusCode = 404; return res.end(JSON.stringify({ error: "Not found" })); }
    return require(file)(req, res);
  }
  const gm = url.pathname.match(/^\/games\/([a-z-]+)\/game\.js$/);
  if (gm && require("./bundle-game").GAMES.includes(gm[1])) {   // bundle the game on request
    try { const js = await require("./bundle-game").bundle({ minify: false, name: gm[1] }); res.setHeader("Content-Type", "text/javascript"); return res.end(js); }
    catch (e) { res.statusCode = 500; return res.end(String(e.message)); }
  }
  if (/^\/p\/[a-z0-9-]+\/?$/i.test(url.pathname)) url.pathname = "/postcards/";
  let file = path.join(root, decodeURIComponent(url.pathname));
  if (!file.startsWith(root) || /[\\/](\.|node_modules|db|scripts|api)/.test(path.relative(root, file) ? "/" + path.relative(root, file) : "")) { res.statusCode = 404; return res.end(); }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
  if (!fs.existsSync(file)) { res.statusCode = 404; return res.end("Not found"); }
  res.setHeader("Content-Type", TYPES[path.extname(file)] || "application/octet-stream");
  fs.createReadStream(file).pipe(res);
}).listen(port, () => console.log(`Mashabiki dev server on http://localhost:${port}`));
