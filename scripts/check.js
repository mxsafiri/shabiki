// "Build" for a no-bundle site: syntax-check every JS file and make sure each API route loads.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const root = path.join(__dirname, "..");
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name === "node_modules" || e.name === "public" || e.name.startsWith(".") ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const files = walk(root).filter(f => f.endsWith(".js"));
for (const f of files) execFileSync(process.execPath, ["--check", f], { stdio: "inherit" });
const routes = files.filter(f => f.includes(`${path.sep}api${path.sep}`) && !f.includes(`${path.sep}_lib${path.sep}`));
for (const r of routes) if (typeof require(r) !== "function") throw new Error(`${path.relative(root, r)} does not export a handler`);
console.log(`build ok: ${files.length} files checked, ${routes.length} API routes`);
