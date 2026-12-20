import { query } from "../db/pool.js";
import { logger } from "../utils/logger.js";
import { clientIp } from "../utils/helpers.js";

export async function audit(
  req: any,
  action: string,
  entity: string | null = null,
  entityId: any = null,
  details: any = null,
  q: any = query,
) {
  try {
    await q(
      "INSERT INTO audit_logs (user_id, action, entity, entity_id, details, ip_address) VALUES (?,?,?,?,?,?)",
      [
        req?.user?.id ?? null,
        action,
        entity,
        entityId,
        details ? String(details).slice(0, 500) : null,
        req ? clientIp(req) : null,
      ],
    );
  } catch (e) {
    logger.error("audit_log_failed", { code: e?.code, message: e?.message });
  }
}
