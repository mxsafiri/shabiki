// Dev tool: render the app icons (home screen, splash, favicon) from the emblem in index.html.
// Run with: node scripts/make-icons.js   (needs Playwright's Chromium). Output: assets/icons/*.png
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const defs = html.slice(html.indexOf("<defs>"), html.indexOf("</defs>") + 7);
const out = path.join(root, "assets", "icons");
fs.mkdirSync(out, { recursive: true });

// pad: share of the canvas left around the emblem; maskable icons need a wide safe zone
const ICONS = [
  ["icon-192.png", 192, 0.14], ["icon-512.png", 512, 0.14],
  ["icon-maskable-512.png", 512, 0.26], ["apple-touch-icon.png", 180, 0.16], ["favicon-32.png", 32, 0.04],
];

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  for (const [name, size, pad] of ICONS) {
    const h = size * (1 - pad * 2), w = h * (200 / 300);
    const round = name.startsWith("favicon") ? "border-radius:22%;" : "";
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<!doctype html><html><body style="margin:0">
      <svg width="0" height="0" style="position:absolute">${defs}</svg>
      <div style="width:${size}px;height:${size}px;display:grid;place-items:center;${round}
        background:radial-gradient(circle at 50% 38%, #0f8a5c, #006b45 55%, #004a30)">
        <svg width="${w}" height="${h}" viewBox="0 0 200 300"><use href="#emblem"/></svg>
      </div></body></html>`);
    await p.waitForTimeout(150);
    await p.screenshot({ path: path.join(out, name), omitBackground: !!round });
    console.log("icon", name);
  }
  await b.close();
})();
