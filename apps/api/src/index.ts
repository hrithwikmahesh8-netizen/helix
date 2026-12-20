import { config } from "./config/index.js";
import { createApp } from "./app.js";
import { pool } from "./db/pool.js";
import { runMigrations } from "./db/migrations.js";
import { cleanupOldErrorLogs } from "./services/errorTracking.js";
import { logger } from "./utils/logger.js";

const app = createApp();

async function start() {
  try {
    const applied = await runMigrations();
    if (applied.length === 0) {
      logger.info("migrations_up_to_date", { database: config.db.database });
    } else {
      logger.info("migrations_applied", {
        database: config.db.database,
        count: applied.length,
        names: applied,
      });
    }
  } catch (e: any) {
    logger.error("migration_failed", { code: e?.code, message: e?.message });
    process.exit(1);
  }

  try {
    await pool.query("SELECT 1");
  } catch (e: any) {
    logger.error("db_connection_failed", { code: e?.code, message: e?.message });
    process.exit(1);
  }

  // Best-effort cleanup of stale error logs on startup, then daily.
  void cleanupOldErrorLogs();
  const cleanupTimer = setInterval(() => void cleanupOldErrorLogs(), 24 * 60 * 60 * 1000);
  cleanupTimer.unref();

  app.listen(config.port, () =>
    logger.info("api_started", { port: config.port, database: config.db.database }),
  );
}

start().catch((e) => {
  logger.error("startup_failed", { message: e?.message });
  process.exit(1);
});
