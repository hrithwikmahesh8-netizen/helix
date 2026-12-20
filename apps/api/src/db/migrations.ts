// Applies ordered SQL files from database/migrations and records each one once.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";
import { config } from "../config/index.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(here, "../../../../database/migrations");

const LOCK_NAME = "helix_schema_migrations";
const LOCK_TIMEOUT_SECONDS = 30;

export async function runMigrations() {
  const connection = await mysql.createConnection({
    ...config.db,
    multipleStatements: true,
  });
  try {
    const [lockRows] = (await connection.query("SELECT GET_LOCK(?, ?) AS got", [
      LOCK_NAME,
      LOCK_TIMEOUT_SECONDS,
    ])) as any;
    const got = Number(lockRows?.[0]?.got);
    if (got !== 1) {
      throw new Error(
        `Could not acquire migration lock "${LOCK_NAME}" (GET_LOCK returned ${got}). Another instance may be migrating.`,
      );
    }
    try {
      await connection.query(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
          name       VARCHAR(190) NOT NULL PRIMARY KEY,
          applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);
      const [rows] = (await connection.query("SELECT name FROM schema_migrations")) as any;
      const applied = new Set((rows as { name: string }[]).map((row) => row.name));
      const files = fs
        .readdirSync(migrationsDir)
        .filter((name) => name.endsWith(".sql"))
        .sort();
      const pending = files.filter((name) => !applied.has(name));
      for (const name of pending) {
        const sql = fs.readFileSync(path.join(migrationsDir, name), "utf8");
        await connection.query(sql);
        await connection.query("INSERT INTO schema_migrations (name) VALUES (?)", [name]);
      }
      return pending;
    } finally {
      try {
        await connection.query("SELECT RELEASE_LOCK(?)", [LOCK_NAME]);
      } catch {
        // Best-effort release; connection end also releases the lock.
      }
    }
  } finally {
    await connection.end();
  }
}
