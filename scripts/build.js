// npm run build: check the code, then copy the static site into public/ (what Vercel serves).
// API functions are served from api/ directly; only the browser files go into public/.
const fs = require("node:fs");
const path = require("node:path");
require("./check");

const root = path.join(__dirname, "..");
const out = path.join(root, "public");
const SITE = /\.(html|css|js|webmanifest)$/;                   // root-level pages, styles and browser scripts
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);
const files = fs.readdirSync(root, { withFileTypes: true }).filter(e => e.isFile() && SITE.test(e.name)).map(e => e.name);
for (const f of files) fs.copyFileSync(path.join(root, f), path.join(out, f));
fs.cpSync(path.join(root, "assets"), path.join(out, "assets"), { recursive: true, filter: (src) => !src.includes(path.join("assets", "rush", "source")) });
for (const dir of ["postcards", "vendor"]) fs.cpSync(path.join(root, dir), path.join(out, dir), { recursive: true });
if (!files.includes("index.html")) throw new Error("index.html is missing");
// Games: bundle each (Three.js + game code) into one minified module
const { GAMES, bundleTo } = require("./bundle-game");
for (const name of GAMES) {
  const game = path.join(out, "games", name);
  fs.mkdirSync(game, { recursive: true });
  for (const f of ["index.html", "game.css"]) fs.copyFileSync(path.join(root, "games", name, f), path.join(game, f));
  bundleTo(path.join(game, "game.js"), name);
}
// Service worker: stamp a build id so phones pick up each release
const build = (process.env.VERCEL_GIT_COMMIT_SHA || Date.now().toString(36)).slice(0, 12);
const swPath = path.join(out, "sw.js");
fs.writeFileSync(swPath, fs.readFileSync(swPath, "utf8").replace("__BUILD__", build));
console.log(`site ok: ${files.length} files + assets/ copied to public/`);
