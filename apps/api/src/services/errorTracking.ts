import { query } from "../db/pool.js";
import { clientIp } from "../utils/helpers.js";
import { logger } from "../utils/logger.js";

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