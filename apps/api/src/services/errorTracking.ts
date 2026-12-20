import { query } from "../db/pool.js";
import { clientIp } from "../utils/helpers.js";
import { logger } from "../utils/logger.js";

export async function cleanupOldErrorLogs(
  days: number = Number(process.env.ERROR_LOG_RETENTION_DAYS || 30),
  q: any = query,
) {
  try {
    const d = Number.isFinite(days) && days > 0 ? days : 30;
    const r = await q(
      "DELETE FROM error_logs WHERE created_at < DATE_SUB(NOW(), INTERVAL ? DAY)",
      [d],
    );
    logger.info("error_log_cleanup", { deleted: r?.affectedRows ?? 0, retentionDays: d });
    return r?.affectedRows ?? 0;
  } catch (e: any) {
    logger.error("error_log_cleanup_failed", { code: e?.code, message: e?.message });
    return 0;
  }
}

export async function recordError(
  req: any,
  payload: {
    source?: string;
    level?: string;
    message?: string;
    stack?: string | null;
    path?: string | null;
    method?: string | null;
    status?: number | null;
    requestId?: string | null;
    userAgent?: string | null;
  } = {},
  q: any = query,
) {
  try {
    await q(
      `INSERT INTO error_logs
       (source, level, message, stack, path, method, status, request_id, user_id, user_agent, ip_address)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      [
        payload.source || "server",
        payload.level || "error",
        payload.message ? String(payload.message).slice(0, 500) : null,
        payload.stack ? String(payload.stack).slice(0, 20000) : null,
        payload.path ?? (req?.originalUrl ?? null),
        payload.method ?? (req?.method ?? null),
        payload.status ?? null,
        payload.requestId ?? (req?.id ?? null),
        req?.user?.id ?? null,
        payload.userAgent ?? (req?.get?.("user-agent") ?? null),
        req ? clientIp(req) : null,
      ],
    );
  } catch (e: any) {
    // Never let error tracking break request handling.
    logger.error("error_tracking_failed", { code: e?.code, message: e?.message });
  }
}