import mysql from "mysql2/promise";
import type { PoolConnection } from "mysql2/promise";
import { config } from "../config/index.js";

export const pool = mysql.createPool({
  ...config.db,
  waitForConnections: true,
  connectionLimit: 10,
  charset: "utf8mb4",
  dateStrings: true, // return DATE/DATETIME as strings (no timezone surprises)
  decimalNumbers: true, // DECIMAL -> number
  multipleStatements: false,
});

export type SqlParam = any;
export type QueryFn = (sql: string, params?: SqlParam[]) => Promise<any>;

// Parameterised query helper (mysql2 escapes every `?` value; never concatenate user input into SQL).
export async function query(sql: string, params: SqlParam[] = []): Promise<any> {
  const [rows] = await pool.query(sql, params);
  return rows as any;
}
export async function one(sql: string, params: SqlParam[] = []): Promise<any> {
  const rows = await query(sql, params);
  return rows[0] || null;
}

// Run fn(q, conn) inside a transaction; commit on success, rollback on error.
export async function withTx<T = any>(
  fn: (q: QueryFn, conn: PoolConnection) => Promise<T>,
): Promise<T> {
  const conn = await pool.getConnection();
  const q: QueryFn = async (sql, params = []) => (await conn.query(sql, params))[0];
  try {
    await conn.beginTransaction();
    const result = await fn(q, conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}
