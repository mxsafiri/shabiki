// Bundles games/stadium-rush/src/main.mjs (and Three.js) into a single browser module.
const path = require("node:path");
const esbuild = require("esbuild");
const entry = path.join(__dirname, "..", "games", "stadium-rush", "src", "main.mjs");
const base = { entryPoints: [entry], bundle: true, format: "esm", target: ["es2020", "safari15"], legalComments: "none", logLevel: "silent" };

async function bundle({ minify = true } = {}) {
  const r = await esbuild.build({ ...base, minify, write: false, sourcemap: minify ? false : "inline" });
  return r.outputFiles[0].text;
}
function bundleTo(file) {
  const r = esbuild.buildSync({ ...base, minify: true, outfile: file });
  const kb = Math.round(require("node:fs").statSync(file).size / 1024);
  console.log(`game ok: ${path.relative(path.join(__dirname, ".."), file)} (${kb} KB)`, r.warnings.length ? r.warnings : "");
}
module.exports = { bundle, bundleTo };
