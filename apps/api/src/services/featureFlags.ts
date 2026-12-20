import { query, one } from "../db/pool.js";

const cache = new Map<string, { enabled: boolean; at: number }>();
const TTL = 30_000;

export async function isFeatureEnabled(name: string): Promise<boolean> {
  const c = cache.get(name);
  if (c && Date.now() - c.at < TTL) return c.enabled;
  try {
    const row: any = await one("SELECT enabled FROM feature_flags WHERE name = ?", [name]);
    const enabled = !!row?.enabled;
    cache.set(name, { enabled, at: Date.now() });
    return enabled;
  } catch {
    return false;
  }
}

export async function setFeatureFlag(name: string, enabled: boolean, description?: string) {
  await query(
    "INSERT INTO feature_flags (name, enabled, description) VALUES (?,?,?) ON DUPLICATE KEY UPDATE enabled=VALUES(enabled), description=COALESCE(VALUES(description), description)",
    [name, enabled ? 1 : 0, description ?? null],
  );
  cache.delete(name);
}

export async function listFeatureFlags() {
  return query("SELECT name, enabled, description, updated_at FROM feature_flags ORDER BY name");
}
