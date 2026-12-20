import { beforeEach, describe, expect, it } from "vitest";
import { buildLocalBackup, importLocalBackup, parseLocalBackup } from "@/lib/local-backup";

const KEY = "helix-state-v4";

beforeEach(() => {
  localStorage.clear();
});

describe("local backup", () => {
  it("exports prototype data without account credentials", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        accounts: [{ id: "a1", email: "me@example.com", hash: "secret" }],
        profile: { name: "Aarav" },
        jobs: [{ id: "j1" }],
        role: "student",
      }),
    );

    const backup = JSON.parse(buildLocalBackup()) as {
      version: number;
      data: Record<string, unknown>;
    };

    expect(backup.version).toBe(1);
    expect(backup.data["profile"]).toEqual({ name: "Aarav" });
    expect(backup.data["jobs"]).toEqual([{ id: "j1" }]);
    expect(backup.data["accounts"]).toBeUndefined();
    expect(backup.data["role"]).toBeUndefined();
  });

  it("rejects invalid or unsupported files", () => {
    expect(parseLocalBackup("not json").ok).toBe(false);
    expect(parseLocalBackup(JSON.stringify({ version: 2, data: {} })).ok).toBe(false);
    expect(parseLocalBackup(JSON.stringify({ version: 1, data: [] })).ok).toBe(false);
  });

  it("imports data and keeps local accounts", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ accounts: [{ id: "keep-me" }], profile: { name: "Old" } }),
    );
    const backup = JSON.stringify({
      version: 1,
      exportedAt: new Date().toISOString(),
      data: { profile: { name: "New" }, jobs: [{ id: "j2" }], accounts: [{ id: "bad" }] },
    });

    expect(importLocalBackup(backup)).toEqual({ ok: true, imported: 2 });
    const saved = JSON.parse(localStorage.getItem(KEY)!) as {
      accounts: { id: string }[];
      profile: { name: string };
      jobs: { id: string }[];
    };
    expect(saved.accounts).toEqual([{ id: "keep-me" }]);
    expect(saved.profile).toEqual({ name: "New" });
    expect(saved.jobs).toEqual([{ id: "j2" }]);
  });
});
