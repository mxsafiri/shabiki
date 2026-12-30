// Bundles each game's src/main.mjs (and Three.js) into a single browser module.
// Games: stadium-rush, penalty, match (Spot Kick and Match share Stadium Rush's stadium, players and ball).
const path = require("node:path");
const esbuild = require("esbuild");
const GAMES = ["stadium-rush", "penalty", "match"];
const entry = (name) => path.join(__dirname, "..", "games", name, "src", "main.mjs");
const base = { bundle: true, format: "esm", target: ["es2020", "safari15"], legalComments: "none", logLevel: "silent" };

async function bundle({ minify = true, name = "stadium-rush" } = {}) {
  const r = await esbuild.build({ ...base, entryPoints: [entry(name)], minify, write: false, sourcemap: minify ? false : "inline" });
  return r.outputFiles[0].text;
}
function bundleTo(file, name = "stadium-rush") {
  const r = esbuild.buildSync({ ...base, entryPoints: [entry(name)], minify: true, outfile: file });
  const kb = Math.round(require("node:fs").statSync(file).size / 1024);
  console.log(`game ok: ${path.relative(path.join(__dirname, ".."), file)} (${kb} KB)`, r.warnings.length ? r.warnings : "");
}
module.exports = { GAMES, bundle, bundleTo };
