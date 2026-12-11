// Apply db/schema.sql then db/seed.sql to DATABASE_URL. Safe to re-run.
//   DATABASE_URL=... node scripts/migrate.js
// Neon: use the DIRECT (non -pooler) connection string for migrations.
// Set DB_DRIVER=neon-http to run over HTTPS (one statement per request) where TCP isn't available.
require("./env");
const fs = require("node:fs");
const path = require("node:path");
const { q, closeDb, driver } = require("../api/_lib/core");
const statements = sql => sql.replace(/^\s*--.*$/gm, "").split(/;\s*(?:\n|$)/).map(s => s.trim()).filter(Boolean);
(async () => {
  for (const f of ["schema.sql", "seed.sql"]) {
    const text = fs.readFileSync(path.join(__dirname, "..", "db", f), "utf8");
    if (driver() === "neon-http") { for (const st of statements(text)) await q(st); }
    else await q(text);
    console.log("applied", f, `(${driver()})`);
  }
  await closeDb();
})().catch(e => { console.error(e.message); process.exit(1); });
