import { runMigrations } from "./migrations.js";
import { config } from "../config/index.js";

runMigrations()
  .then((applied) => {
    if (applied.length === 0) console.log(`Database "${config.db.database}" is up to date.`);
    else console.log(`Applied ${applied.length} migration(s): ${applied.join(", ")}`);
  })
  .catch((error) => {
    console.error("Migration failed:", error.code || "", error.message);
    process.exit(1);
  });
