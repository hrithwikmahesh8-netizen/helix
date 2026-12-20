// Creates the database (if missing), applies the baseline schema and pending migrations.
// Use --drop to wipe first. Never point DB_NAME at production when using --drop.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";
import { config } from "../config/index.js";
import { runMigrations } from "./migrations.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.resolve(here, "../../../../database/schema.sql");

export async function initDb({ drop = false } = {}) {
  if (drop && process.env.NODE_ENV === "production") {
    throw new Error("Refusing to drop the database in production.");
  }
  const { database, ...conn } = config.db;
  const connection = await mysql.createConnection({ ...conn, multipleStatements: true });
  try {
    if (drop) await connection.query(`DROP DATABASE IF EXISTS \`${database}\``);
    await connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
    await connection.query(`USE \`${database}\``);
    await connection.query(fs.readFileSync(schemaPath, "utf8"));
  } finally {
    await connection.end();
  }
  await runMigrations();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  initDb({ drop: process.argv.includes("--drop") })
    .then(() => {
      console.log(`Database "${config.db.database}" ready.`);
      process.exit(0);
    })
    .catch((error) => {
      console.error("DB init failed:", error.code || "", error.message);
      process.exit(1);
    });
}
