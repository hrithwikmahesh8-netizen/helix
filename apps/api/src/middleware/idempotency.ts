import { query, one } from "../db/pool.js";
import { asyncH } from "../utils/helpers.js";

export function idempotency() {
  return async (req: any, res: any, next: any) => {
    const key = req.get("idempotency-key");
    if (!key) return next();
    const userId = req.user?.id ?? null;
    const path = req.path;
    const method = req.method;
    try {
      const existing: any = await one(
        "SELECT status_code, response_body, expires_at FROM idempotency_keys WHERE user_id <=> ? AND `key` = ? AND method = ? AND path = ? AND expires_at > NOW()",
        [userId, key, method, path],
      );
      if (existing) {
        res.status(existing.status_code);
        try {
          res.json(JSON.parse(existing.response_body));
        } catch {
          res.send(existing.response_body);
        }
        return;
      }
    } catch (e) {
      // Fall through and process normally if lookup fails.
    }

    const originalJson = res.json.bind(res);
    let captured: any;
    res.json = (body: any) => {
      captured = body;
      return originalJson(body);
    };

    res.on("finish", () => {
      if (res.statusCode >= 200 && res.statusCode < 300 && captured !== undefined) {
        const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);
        query(
          "INSERT INTO idempotency_keys (`key`, user_id, path, method, status_code, response_body, expires_at) VALUES (?,?,?,?,?,?,?)",
          [key, userId, path, method, res.statusCode, JSON.stringify(captured), expires],
        ).catch(() => {});
      }
    });

    next();
  };
}
