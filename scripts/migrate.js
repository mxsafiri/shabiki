// Apply db/schema.sql then db/seed.sql to DATABASE_URL. Safe to re-run.
//   DATABASE_URL=... node scripts/migrate.js
require("./env");
const fs = require("node:fs");
const path = require("node:path");
const { db } = require("../api/_lib/core");
(async () => {
  for (const f of ["schema.sql", "seed.sql"]) {
    await db().query(fs.readFileSync(path.join(__dirname, "..", "db", f), "utf8"));
    console.log("applied", f);
  }
  await db().end();
})().catch(e => { console.error(e.message); process.exit(1); });
