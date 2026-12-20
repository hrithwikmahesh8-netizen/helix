import { Router } from "express";
import bcrypt from "bcryptjs";
import { z, validate, optStr, optNum, optInt } from "../middleware/validate.js";
import { authenticate, createSession, destroySession } from "../middleware/auth.js";
import { withTx, one, query } from "../db/pool.js";
import { asyncH, ok, HttpError } from "../utils/helpers.js";
import { audit } from "../services/audit.js";
import { idempotency } from "../middleware/idempotency.js";
import { logger } from "../utils/logger.js";
import { notify } from "../services/notify.js";
import { sendEmail } from "../services/email.js";
import crypto from "node:crypto";

const router = Router();

const password = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(72)
  .regex(/[A-Za-z]/, "Password needs a letter")
  .regex(/\d/, "Password needs a number");
const base = {
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(190),
  password,
  phone: optStr(30),
};

const registerSchema = z.discriminatedUnion("role", [
  z.object({
    ...base,
    role: z.literal("student"),
    department: optStr(80),
    degree: optStr(40),
    cgpa: optNum(0, 10),
    graduationYear: optInt(2000, 2100),
    rollNo: optStr(40),
  }),
  z.object({
    ...base,
    role: z.literal("hr"),
    company: z.object({
      name: z.string().trim().min(2).max(160),
      industry: optStr(100),
      website: optStr(255),
      location: optStr(120),
      contactEmail: z.preprocess(
        (v) => (v === "" ? undefined : v),
        z.string().email().max(190).optional(),
      ),
      description: optStr(2000),
    }),
  }),
]);

const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

router.post(
  "/register",
  idempotency(),
  validate(registerSchema),
  asyncH(async (req, res) => {
    const b = req.body;
    const hash = await bcrypt.hash(b.password, 10);
    const userId = await withTx(async (q) => {
      const status = b.role === "hr" ? "pending" : "active";
      const r = await q(
        "INSERT INTO users (email, password_hash, name, phone, role, status) VALUES (?,?,?,?,?,?)",
        [b.email, hash, b.name, b.phone ?? null, b.role, status],
      );
      const id = r.insertId;
      if (b.role === "student") {
        await q(
          `INSERT INTO student_profiles (user_id, roll_no, department, degree, cgpa, graduation_year, skills_json)
           VALUES (?,?,?,?,?,?,?)`,
          [
            id,
            b.rollNo ?? null,
            b.department ?? null,
            b.degree ?? null,
            b.cgpa ?? null,
            b.graduationYear ?? null,
            "[]",
          ],
        );
      } else {
        const c = b.company;
        await q(
          `INSERT INTO companies (hr_user_id, name, industry, website, location, contact_email, description)
           VALUES (?,?,?,?,?,?,?)`,
          [
            id,
            c.name,
            c.industry ?? null,
            c.website ?? null,
            c.location ?? null,
            c.contactEmail ?? b.email,
            c.description ?? null,
          ],
        );
        const admins = await q("SELECT id FROM users WHERE role='admin' AND status='active'");
        for (const admin of admins) {
          await notify(
            admin.id,
            "New recruiter awaiting approval",
            `${c.name} (${b.email}) registered and needs verification.`,
            "approval",
            "/admin/companies",
            q,
          );
        }
      }
      return id;
    });
    await audit(
      { user: { id: userId }, ip: req.ip },
      "user.register",
      "user",
      userId,
      `role=${b.role}`,
    );
    ok(
      res,
      {
        message:
          b.role === "hr"
            ? "Registered. An administrator must verify your company before you can log in."
            : "Registered successfully. You can log in now.",
        userId,
      },
      201,
    );
  }),
);

router.post(
  "/login",
  validate(
    z.object({
      email: z.string().trim().toLowerCase().email(),
      password: z.string().min(1).max(72),
    }),
  ),
  asyncH(async (req, res) => {
    const { email, password: pw } = req.body;
    const user = await one("SELECT * FROM users WHERE email = ?", [email]);
    if (user && user.locked_until && new Date(user.locked_until) > new Date()) {
      await audit({ user, ip: req.ip }, "user.login_failed", "user", user.id, "account_locked");
      throw new HttpError(429, "Account temporarily locked. Try again later.");
    }
    const valid = await bcrypt.compare(pw, user ? user.password_hash : DUMMY_HASH);
    if (!user || !valid) {
      if (user) {
        const next = (user.failed_login_count || 0) + 1;
        const lock = next >= 5 ? "DATE_ADD(NOW(), INTERVAL 15 MINUTE)" : "NULL";
        await query(
          `UPDATE users SET failed_login_count = ?, locked_until = ${lock} WHERE id = ?`,
          [next, user.id],
        );
      }
      await audit({ user: user ? { id: user.id } : null, ip: req.ip }, "user.login_failed", "user", user?.id ?? null, "invalid_credentials");
      throw new HttpError(401, "Invalid email or password");
    }
    if (user.failed_login_count) {
      await query("UPDATE users SET failed_login_count = 0, locked_until = NULL WHERE id = ?", [user.id]);
    }
    if (user.status === "pending") {
      await audit({ user, ip: req.ip }, "user.login_failed", "user", user.id, "pending_approval");
      throw new HttpError(403, "Your account is awaiting administrator approval.");
    }
    if (user.status === "rejected") {
      await audit({ user, ip: req.ip }, "user.login_failed", "user", user.id, "rejected");
      throw new HttpError(403, "Your registration was rejected. Contact the placement office.");
    }
    if (user.status !== "active") {
      await audit({ user, ip: req.ip }, "user.login_failed", "user", user.id, `status=${user.status}`);
      throw new HttpError(403, `Your account is ${user.status}. Contact an administrator.`);
    }
    await query("UPDATE users SET last_login_at = NOW() WHERE id = ?", [user.id]);
    await createSession(user, req, res);
    await audit({ user, ip: req.ip }, "user.login", "user", user.id);
    ok(res, { user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  }),
);

router.post(
  "/logout",
  authenticate,
  asyncH(async (req, res) => {
    await destroySession(req, res);
    await audit(req, "user.logout", "user", req.user.id);
    ok(res, { message: "Signed out" });
  }),
);

router.get(
  "/me",
  authenticate,
  asyncH(async (req, res) => {
    const user = await one(
      "SELECT id, name, email, phone, role, status, created_at FROM users WHERE id = ?",
      [req.user.id],
    );
    const unread = await one(
      "SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND is_read = 0",
      [req.user.id],
    );
    const session = await one("SELECT expires_at FROM sessions WHERE id = ?", [req.sessionId]);
    ok(res, { user, unreadNotifications: unread.n, sessionExpiresAt: session?.expires_at ?? null });
  }),
);

router.put(
  "/password",
  authenticate,
  validate(z.object({ currentPassword: z.string().min(1), newPassword: password })),
  asyncH(async (req, res) => {
    const user = await one("SELECT password_hash FROM users WHERE id = ?", [req.user.id]);
    if (!(await bcrypt.compare(req.body.currentPassword, user.password_hash))) {
      throw new HttpError(400, "Current password is incorrect");
    }
    await query("UPDATE users SET password_hash = ? WHERE id = ?", [
      await bcrypt.hash(req.body.newPassword, 10),
      req.user.id,
    ]);
    await query("UPDATE sessions SET revoked_at = NOW() WHERE user_id = ? AND id <> ?", [
      req.user.id,
      req.sessionId,
    ]);
    await audit(req, "user.password_change", "user", req.user.id);
    ok(res, { message: "Password updated. Other sessions were signed out." });
  }),
);

router.post(
  "/forgot-password",
  validate(z.object({ email: z.string().trim().toLowerCase().email() })),
  asyncH(async (req, res) => {
    const { email } = req.body;
    const user = await one("SELECT id, email, name FROM users WHERE email = ? AND status = 'active'", [email]);
    // Always respond the same way to avoid account enumeration.
    const message = "If that email exists, a password reset link has been sent.";
    if (user) {
      const token = crypto.randomBytes(32).toString("hex");
      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
      await query("DELETE FROM password_reset_tokens WHERE user_id = ?", [user.id]);
      await query(
        "INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?,?, DATE_ADD(NOW(), INTERVAL 1 HOUR))",
        [user.id, tokenHash],
      );
      const base = process.env.APP_URL || process.env.FRONTEND_URL || "http://localhost:5173";
      const link = `${base.replace(/\/$/, "")}/reset-password?token=${token}`;
      try {
        await sendEmail(
          user.email,
          "Reset your Helix password",
          `<p>Hi ${user.name},</p><p>Reset your password using this link (valid for 1 hour):</p><p><a href="${link}">${link}</a></p><p>If you did not request this, ignore this email.</p>`,
        );
      } catch (e) {
        // eslint-disable-next-line no-console
        logger.error("auth_reset_email_failed", { message: (e as Error).message });
      }
      await audit({ user, ip: req.ip }, "user.password_reset_request", "user", user.id);
    }
    ok(res, { message });
  }),
);

router.post(
  "/reset-password",
  validate(
    z.object({
      token: z.string().trim().min(10),
      password,
    }),
  ),
  asyncH(async (req, res) => {
    const tokenHash = crypto.createHash("sha256").update(req.body.token).digest("hex");
    const row = await one(
      "SELECT prt.id, prt.user_id FROM password_reset_tokens prt WHERE prt.token_hash = ? AND prt.used_at IS NULL AND prt.expires_at > NOW()",
      [tokenHash],
    );
    if (!row) {
      await audit({ ip: req.ip }, "user.password_reset_failed", "user", null, "invalid_or_expired_token");
      throw new HttpError(400, "This reset link is invalid or has expired.");
    }
    const hash = await bcrypt.hash(req.body.password, 10);
    await withTx(async (q) => {
      await q("UPDATE users SET password_hash = ? WHERE id = ?", [hash, row.user_id]);
      await q("UPDATE password_reset_tokens SET used_at = NOW() WHERE id = ?", [row.id]);
      await q("UPDATE sessions SET revoked_at = NOW() WHERE user_id = ?", [row.user_id]);
    });
    await audit({ user: { id: row.user_id }, ip: req.ip }, "user.password_reset", "user", row.user_id);
    ok(res, { message: "Password reset successfully. You can sign in now." });
  }),
);

export default router;
