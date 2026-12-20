import { query } from "../db/pool.js";
import { logger } from "../utils/logger.js";

export async function cleanupOldData() {
  const tasks: { name: string; sql: string; params?: any[] }[] = [
    { name: "error_logs", sql: "DELETE FROM error_logs WHERE created_at < DATE_SUB(NOW(), INTERVAL ? DAY)", params: [Number(process.env.ERROR_LOG_RETENTION_DAYS || 30)] },
    { name: "idempotency_keys", sql: "DELETE FROM idempotency_keys WHERE expires_at < NOW()" },
    { name: "sessions", sql: "DELETE FROM sessions WHERE revoked_at IS NOT NULL OR expires_at < NOW() - INTERVAL 7 DAY" },
    { name: "password_reset_tokens", sql: "DELETE FROM password_reset_tokens WHERE used_at IS NOT NULL OR expires_at < NOW() - INTERVAL 7 DAY" },
  ];
  for (const t of tasks) {
    try {
      const r: any = await query(t.sql, t.params);
      logger.info("data_cleanup", { table: t.name, deleted: r?.affectedRows ?? 0 });
    } catch (e: any) {
      logger.error("data_cleanup_failed", { table: t.name, code: e?.code, message: e?.message });
    }
  }
}
