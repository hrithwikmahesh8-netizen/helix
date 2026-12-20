import { config } from "./config/index.js";
import { createApp } from "./app.js";
import { pool } from "./db/pool.js";

const app = createApp();
pool
  .query("SELECT 1")
  .then(() => {
    app.listen(config.port, () =>
      console.log(`API running on http://localhost:${config.port}  (db: ${config.db.database})`),
    );
  })
  .catch((e) => {
    console.error("\nCannot connect to MySQL:", e.code || "", e.message);
    console.error(
      "Check DB_HOST / DB_USER / DB_PASSWORD in server/.env, that MySQL is running, and that you ran: npm run db:init\n",
    );
    process.exit(1);
  });
