import crypto from "node:crypto";
import type { Request } from "express";
import { config } from "../config/index.js";
import { one, query } from "../db/pool.js";
import { HttpError } from "../utils/helpers.js";

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  phone: string | null;
  role: string;
  status: string;
}

// Wait until an unread request body is fully drained before sending an error.
// This lets rejected multipart uploads receive a 401/403 response instead of a connection reset.
export function drainRequest(req: Request): Promise<void> {
  if (req.readableEnded || req.complete) return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    let timer: NodeJS.Timeout | undefined;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      req.off("end", finish);
      req.off("close", finish);
      req.off("error", finish);
      req.off("aborted", finish);
      resolve();
    };
    timer = setTimeout(finish, 10000);
    req.once("end", finish);
    req.once("close", finish);
    req.once("error", finish);
    req.once("aborted", finish);
    try {
      req.resume();
    } catch {
      finish();
    }
  });
}

const hash = (value) => crypto.createHash("sha256").update(value).digest("hex");

function safeEqualHex(a, b) {
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

const cookieOptions = () => ({
  sameSite: "lax",
  secure: config.session.secure,
  path: "/",
});

export async function createSession(user, req, res) {
  const token = crypto.randomBytes(32).toString("hex");
  const csrf = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + config.session.ttlMs);
  await query(
    `INSERT INTO sessions (user_id, token_hash, csrf_hash, user_agent, ip_address, expires_at)
     VALUES (?,?,?,?,?,?)`,
    [
      user.id,
      hash(token),
      hash(csrf),
      String(req.get("user-agent") || "").slice(0, 255) || null,
      String(req.ip || "").slice(0, 64) || null,
      expiresAt,
    ],
  );
  res.cookie(config.session.cookieName, token, {
    ...cookieOptions(),
    httpOnly: true,
    maxAge: config.session.ttlMs,
  });
  res.cookie(config.session.csrfCookieName, csrf, {
    ...cookieOptions(),
    httpOnly: false,
    maxAge: config.session.ttlMs,
  });
  return { expiresAt };
}

export async function destroySession(req, res) {
  if (req.sessionId) {
    await query("UPDATE sessions SET revoked_at = NOW() WHERE id = ? AND revoked_at IS NULL", [
      req.sessionId,
    ]);
  }
  res.clearCookie(config.session.cookieName, { ...cookieOptions(), httpOnly: true });
  res.clearCookie(config.session.csrfCookieName, { ...cookieOptions(), httpOnly: false });
}

function sessionToken(req) {
  const cookieToken = req.cookies?.[config.session.cookieName];
  if (cookieToken) return cookieToken;
  const header = req.headers.authorization || "";
  return header.startsWith("Bearer ") ? header.slice(7) : null;
}

// Cookie session with a database lookup on every request.
// Suspended accounts and revoked sessions lose access immediately.
export async function authenticate(req, _res, next) {
  try {
    const token = sessionToken(req);
    if (!token) throw new HttpError(401, "Authentication required");
    const row = await one(
      `SELECT s.id AS session_id, s.csrf_hash, u.id, u.email, u.name, u.phone, u.role, u.status
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.revoked_at IS NULL AND s.expires_at > NOW()`,
      [hash(token)],
    );
    if (!row) throw new HttpError(401, "Session expired or invalid. Sign in again.");
    if (row.status !== "active") throw new HttpError(403, `Account is ${row.status}`);
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
      const header = req.get("x-csrf-token");
      if (!header || !safeEqualHex(hash(header), row.csrf_hash)) {
        throw new HttpError(403, "Invalid or missing CSRF token");
      }
    }
    req.user = {
      id: row.id,
      email: row.email,
      name: row.name,
      phone: row.phone,
      role: row.role,
      status: row.status,
    };
    req.sessionId = row.session_id;
    next();
  } catch (error) {
    // Drain unread upload bodies so the client receives the 401/403 instead of a reset.
    await drainRequest(req);
    next(error);
  }
}

export const requireRole =
  (...roles) =>
  (req, _res, next) =>
    roles.includes(req.user?.role)
      ? next()
      : next(new HttpError(403, "You do not have permission to perform this action"));

// HR users must also have an approved company before posting jobs / viewing applicants.
export async function requireApprovedCompany(req, _res, next) {
  try {
    const company = await one("SELECT * FROM companies WHERE hr_user_id = ?", [req.user.id]);
    if (!company) throw new HttpError(403, "No company profile found for this account");
    if (company.verification_status !== "approved") {
      throw new HttpError(
        403,
        `Company verification is ${company.verification_status}. An administrator must approve it first.`,
      );
    }
    req.company = company;
    next();
  } catch (error) {
    next(error);
  }
}
