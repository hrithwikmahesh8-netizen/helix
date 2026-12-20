import { config } from "./config/index.js";
import { createApp } from "./app.js";
import { pool } from "./db/pool.js";
import { runMigrations } from "./db/migrations.js";
import { cleanupOldData } from "./services/cleanup.js";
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

  // Best-effort cleanup of stale data on startup, then daily.
  void cleanupOldData();
  const cleanupTimer = setInterval(() => void cleanupOldData(), 24 * 60 * 60 * 1000);
  cleanupTimer.unref();

  const server = app.listen(config.port, () =>
    logger.info("api_started", { port: config.port, database: config.db.database }),
  );

  const shutdown = (signal: string) => {
    logger.info("shutdown_started", { signal });
    clearInterval(cleanupTimer);
    server.close(async () => {
      try {
        await pool.end();
      } catch (e: any) {
        logger.error("pool_close_failed", { message: e?.message });
      }
      logger.info("shutdown_complete", {});
      process.exit(0);
    });
    // Force exit if graceful close hangs.
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

start().catch((e) => {
  logger.error("startup_failed", { message: e?.message });
  process.exit(1);
});
