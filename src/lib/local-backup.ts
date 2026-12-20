// Local backup for prototype data. It never exports password hashes or account records.
const STORAGE_KEY = "helix-state-v4";
const BACKUP_VERSION = 1;

const ALLOWED_KEYS = [
  "profile",
  "applications",
  "candidates",
  "notifications",
  "drives",
  "users",
  "companies",
  "jobs",
  "savedJobIds",
  "registeredDriveIds",
  "announcements",
  "audit",
  "company",
  "lastAts",
  "tests",
  "attempts",
  "permissions",
  "slices",
] as const;

export type LocalBackup = {
  version: 1;
  exportedAt: string;
  data: Record<string, unknown>;
};

function readState(): Record<string, unknown> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export function buildLocalBackup(): string {
  const state = readState();
  const data: Record<string, unknown> = {};
  for (const key of ALLOWED_KEYS) {
    if (key in state) data[key] = state[key];
  }
  const backup: LocalBackup = {
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    data,
  };
  return JSON.stringify(backup, null, 2);
}

export function parseLocalBackup(
  json: string,
): { ok: true; data: Record<string, unknown> } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, error: "The backup file is not valid JSON." };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: "The backup file has an unexpected shape." };
  }
  const backup = parsed as Partial<LocalBackup>;
  if (backup.version !== BACKUP_VERSION) {
    return { ok: false, error: "The backup version is not supported." };
  }
  if (!backup.data || typeof backup.data !== "object" || Array.isArray(backup.data)) {
    return { ok: false, error: "The backup has no data object." };
  }
  const data: Record<string, unknown> = {};
  for (const key of ALLOWED_KEYS) {
    if (key in backup.data) data[key] = backup.data[key];
  }
  return { ok: true, data };
}

export function importLocalBackup(
  json: string,
): { ok: true; imported: number } | { ok: false; error: string } {
  if (typeof window === "undefined") {
    return { ok: false, error: "Local backup is only available in the browser." };
  }
  const parsed = parseLocalBackup(json);
  if (!parsed.ok) return parsed;
  const existing = readState();
  const next = {
    ...existing,
    ...parsed.data,
    // Keep local prototype accounts. Backups never contain credentials.
    accounts: existing["accounts"] ?? [],
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    return { ok: false, error: "The browser could not save the backup. Storage may be full." };
  }
  return { ok: true, imported: Object.keys(parsed.data).length };
}

export function downloadLocalBackup(): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const blob = new Blob([buildLocalBackup()], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `helix-local-backup-${new Date().toISOString().slice(0, 10)}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}
