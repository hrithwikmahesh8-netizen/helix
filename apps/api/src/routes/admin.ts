import { Router } from "express";
import bcrypt from "bcryptjs";
import { z, validate, idParam, optStr } from "../middleware/validate.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { query, one, withTx } from "../db/pool.js";
import { asyncH, ok, HttpError, pageParams, escapeLike } from "../utils/helpers.js";
import { notify } from "../services/notify.js";
import { audit } from "../services/audit.js";
import { isFeatureEnabled, setFeatureFlag, listFeatureFlags } from "../services/featureFlags.js";

const router = Router();
router.use(authenticate, requireRole("admin")); // every admin endpoint requires an authenticated, active admin

const pw = z
  .string()
  .min(8)
  .max(72)
  .regex(/[A-Za-z]/)
  .regex(/\d/);
const shapeUser = (u) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  phone: u.phone,
  role: u.role,
  status: u.status,
  lastLoginAt: u.last_login_at,
  createdAt: u.created_at,
  company: u.company_name || undefined,
});

async function activeAdminCount(q = query) {
  return (await q("SELECT COUNT(*) AS n FROM users WHERE role='admin' AND status='active'"))[0].n;
}

router.get(
  "/users",
  asyncH(async (req, res) => {
    const { role, status, q } = req.query as any;
    const where: string[] = [],
      params: any[] = [];
    if (["student", "hr", "placement", "admin"].includes(role)) {
      where.push("u.role = ?");
      params.push(role);
    }
    if (["active", "pending", "rejected", "suspended", "inactive"].includes(status)) {
      where.push("u.status = ?");
      params.push(status);
    }
    if (q) {
      where.push("(u.name LIKE ? OR u.email LIKE ?)");
      const l = `%${escapeLike(String(q).slice(0, 80))}%`;
      params.push(l, l);
    }
    const { page, limit, offset } = pageParams(req.query, 25);
    const w = where.length ? "WHERE " + where.join(" AND ") : "";
    const total = (await one(`SELECT COUNT(*) AS n FROM users u ${w}`, params)).n;
    const rows = await query(
      `SELECT u.*, c.name AS company_name FROM users u LEFT JOIN companies c ON c.hr_user_id = u.id ${w} ORDER BY u.created_at DESC, u.id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );
    ok(res, { total, page, limit, users: rows.map(shapeUser) });
  }),
);

router.post(
  "/users",
  validate(
    z.object({
      name: z.string().trim().min(2).max(120),
      email: z.string().trim().toLowerCase().email().max(190),
      password: pw,
      role: z.enum(["placement", "admin", "student"]),
      phone: optStr(30),
    }),
  ),
  asyncH(async (req, res) => {
    const b = req.body;
    const id = await withTx(async (q) => {
      const r = await q(
        "INSERT INTO users (email, password_hash, name, phone, role, status) VALUES (?,?,?,?,?,?)",
        [b.email, await bcrypt.hash(b.password, 10), b.name, b.phone ?? null, b.role, "active"],
      );
      if (b.role === "student")
        await q("INSERT INTO student_profiles (user_id, skills_json) VALUES (?, '[]')", [
          r.insertId,
        ]);
      return r.insertId;
    });
    await audit(req, "admin.user_create", "user", id, `role=${b.role}`);
    ok(res, { id }, 201);
  }),
);

router.patch(
  "/users/:id/status",
  idParam(),
  validate(z.object({ status: z.enum(["active", "inactive", "suspended"]) })),
  asyncH(async (req, res) => {
    const u = await one("SELECT * FROM users WHERE id = ?", [req.params.id]);
    if (!u) throw new HttpError(404, "User not found");
    if (u.id === req.user.id) throw new HttpError(400, "You cannot change your own account status");
    if (u.status === "pending" || u.status === "rejected")
      throw new HttpError(
        400,
        "Use company verification to approve or reject recruiter registrations",
      );
    if (u.role === "admin" && req.body.status !== "active" && (await activeAdminCount()) <= 1)
      throw new HttpError(400, "Cannot deactivate the last active administrator");
    await query("UPDATE users SET status = ? WHERE id = ?", [req.body.status, u.id]);
    await audit(req, "admin.user_status", "user", u.id, `${u.status} -> ${req.body.status}`);
    ok(res, { id: u.id, status: req.body.status });
  }),
);

router.patch(
  "/users/:id/role",
  idParam(),
  validate(z.object({ role: z.enum(["student", "placement", "admin"]) })),
  asyncH(async (req, res) => {
    const u = await one("SELECT * FROM users WHERE id = ?", [req.params.id]);
    if (!u) throw new HttpError(404, "User not found");
    if (u.id === req.user.id) throw new HttpError(400, "You cannot change your own role");
    if (u.role === "hr")
      throw new HttpError(400, "Recruiter accounts are tied to a company and cannot change role");
    if (u.role === "admin" && req.body.role !== "admin" && (await activeAdminCount()) <= 1)
      throw new HttpError(400, "Cannot demote the last administrator");
    await withTx(async (q) => {
      await q("UPDATE users SET role = ? WHERE id = ?", [req.body.role, u.id]);
      if (req.body.role === "student")
        await q("INSERT IGNORE INTO student_profiles (user_id, skills_json) VALUES (?, '[]')", [
          u.id,
        ]);
    });
    await audit(req, "admin.user_role", "user", u.id, `${u.role} -> ${req.body.role}`);
    ok(res, { id: u.id, role: req.body.role });
  }),
);

router.get(
  "/companies",
  asyncH(async (req, res) => {
    const statusQuery = req.query.status as any;
    const st = ["pending", "approved", "rejected"].includes(statusQuery) ? statusQuery : null;
    const rows = await query(
      `SELECT c.*, u.name AS hr_name, u.email AS hr_email, u.status AS hr_status, (SELECT COUNT(*) FROM jobs j WHERE j.company_id = c.id) AS jobs
     FROM companies c JOIN users u ON u.id = c.hr_user_id ${st ? "WHERE c.verification_status = ?" : ""} ORDER BY FIELD(c.verification_status,'pending','approved','rejected'), c.created_at DESC`,
      st ? [st] : [],
    );
    ok(res, {
      companies: rows.map((c) => ({
        id: c.id,
        name: c.name,
        industry: c.industry,
        website: c.website,
        location: c.location,
        contactEmail: c.contact_email,
        description: c.description,
        verificationStatus: c.verification_status,
        verificationNote: c.verification_note,
        hrName: c.hr_name,
        hrEmail: c.hr_email,
        hrStatus: c.hr_status,
        jobs: c.jobs,
        createdAt: c.created_at,
      })),
    });
  }),
);

router.patch(
  "/companies/:id/verification",
  idParam(),
  validate(z.object({ status: z.enum(["approved", "rejected"]), note: optStr(255) })),
  asyncH(async (req, res) => {
    const c = await one("SELECT * FROM companies WHERE id = ?", [req.params.id]);
    if (!c) throw new HttpError(404, "Company not found");
    const { status, note } = req.body;
    await withTx(async (q) => {
      await q(
        "UPDATE companies SET verification_status=?, verification_note=?, verified_by=?, verified_at=NOW() WHERE id=?",
        [status, note ?? null, req.user.id, c.id],
      );
      await q("UPDATE users SET status = ? WHERE id = ? AND role = ?", [
        status === "approved" ? "active" : "rejected",
        c.hr_user_id,
        "hr",
      ]);
      if (status === "rejected")
        await q("UPDATE jobs SET status='closed' WHERE company_id = ?", [c.id]);
      await notify(
        c.hr_user_id,
        `Company ${status}`,
        status === "approved"
          ? "Your company was verified. You can now post jobs."
          : `Your company verification was rejected.${note ? " Reason: " + note : ""}`,
        "approval",
        "/hr/company",
        q,
      );
    });
    await audit(req, `admin.company_${status}`, "company", c.id, c.name);
    ok(res, { id: c.id, verificationStatus: status });
  }),
);

router.get(
  "/stats",
  asyncH(async (_req, res) => {
    const counts = await one(`SELECT
    (SELECT COUNT(*) FROM users) AS users, (SELECT COUNT(*) FROM users WHERE role='student') AS students,
    (SELECT COUNT(*) FROM users WHERE role='hr') AS recruiters, (SELECT COUNT(*) FROM users WHERE role='placement') AS placement_staff,
    (SELECT COUNT(*) FROM users WHERE role='admin') AS admins, (SELECT COUNT(*) FROM users WHERE status='suspended') AS suspended,
    (SELECT COUNT(*) FROM companies WHERE verification_status='pending') AS pending_companies,
    (SELECT COUNT(*) FROM jobs) AS jobs, (SELECT COUNT(*) FROM jobs WHERE status='open') AS open_jobs,
    (SELECT COUNT(*) FROM applications) AS applications, (SELECT COUNT(*) FROM resumes) AS resumes,
    (SELECT ROUND(AVG(ats_score),1) FROM resume_analyses WHERE status='ok') AS avg_ats,
    (SELECT COUNT(*) FROM placement_drives) AS drives, (SELECT COUNT(*) FROM job_fairs) AS fairs`);
    const signups = await query(
      "SELECT DATE(created_at) AS day, COUNT(*) AS n FROM users WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 30 DAY) GROUP BY DATE(created_at) ORDER BY day",
    );
    const appsByStatus = await query(
      "SELECT status, COUNT(*) AS n FROM applications GROUP BY status",
    );
    const usersByRole = await query("SELECT role, COUNT(*) AS n FROM users GROUP BY role");
    ok(res, { counts, signups, applicationsByStatus: appsByStatus, usersByRole });
  }),
);

router.get(
  "/placement-outcomes",
  asyncH(async (_req, res) => {
    const byCompany = await query(
      `SELECT c.name AS company, COUNT(*) AS offers
       FROM applications a JOIN jobs j ON j.id=a.job_id JOIN companies c ON c.id=j.company_id
       WHERE a.status='Selected' GROUP BY c.id ORDER BY offers DESC LIMIT 20`,
    );
    const byDepartment = await query(
      `SELECT sp.department, COUNT(*) AS total, SUM(CASE WHEN a.status='Selected' THEN 1 ELSE 0 END) AS offers
       FROM applications a JOIN student_profiles sp ON sp.user_id=a.student_id
       GROUP BY sp.department ORDER BY total DESC`,
    );
    const totals = await one(
      `SELECT COUNT(*) AS total, SUM(CASE WHEN status='Selected' THEN 1 ELSE 0 END) AS offers,
              SUM(CASE WHEN status='Rejected' THEN 1 ELSE 0 END) AS rejected FROM applications`,
    );
    ok(res, { byCompany, byDepartment, totals });
  }),
);

router.get(
  "/feature-flags",
  asyncH(async (_req, res) => {
    const rows = await listFeatureFlags();
    ok(res, { flags: rows });
  }),
);

router.put(
  "/feature-flags/:name",
  asyncH(async (req, res) => {
    const name = String(req.params.name).slice(0, 80);
    const enabled = !!req.body?.enabled;
    await setFeatureFlag(name, enabled, req.body?.description);
    await audit(req, "admin.feature_flag_toggle", "feature_flag", null, `${name}=${enabled}`);
    ok(res, { name, enabled });
  }),
);

router.get(
  "/audit-logs",
  asyncH(async (req, res) => {
    const { page, limit, offset } = pageParams(req.query, 30);
    const qp = req.query as any;
    const where: string[] = [],
      params: any[] = [];
    if (qp.action) {
      where.push("a.action LIKE ?");
      params.push(`${escapeLike(String(qp.action).slice(0, 40))}%`);
    }
    if (qp.q) {
      where.push("(a.details LIKE ? OR u.email LIKE ?)");
      const l = `%${escapeLike(String(qp.q).slice(0, 60))}%`;
      params.push(l, l);
    }
    const w = where.length ? "WHERE " + where.join(" AND ") : "";
    const total = (
      await one(
        `SELECT COUNT(*) AS n FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id ${w}`,
        params,
      )
    ).n;
    const rows = await query(
      `SELECT a.*, u.email, u.role FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id ${w} ORDER BY a.id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );
    ok(res, {
      total,
      page,
      limit,
      logs: rows.map((r) => ({
        id: r.id,
        action: r.action,
        entity: r.entity,
        entityId: r.entity_id,
        details: r.details,
        ip: r.ip_address,
        user: r.email,
        role: r.role,
        createdAt: r.created_at,
      })),
    });
  }),
);

// Monitoring lists
router.get(
  "/jobs",
  asyncH(async (_req, res) => {
    const rows = await query(
      `SELECT j.id, j.title, j.job_type, j.status, j.deadline, c.name AS company, (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id) AS applicants FROM jobs j JOIN companies c ON c.id = j.company_id ORDER BY j.created_at DESC LIMIT 200`,
    );
    ok(res, {
      jobs: rows.map((r) => ({
        id: r.id,
        title: r.title,
        jobType: r.job_type,
        status: r.status,
        deadline: r.deadline,
        company: r.company,
        applicants: r.applicants,
      })),
    });
  }),
);
router.get(
  "/applications",
  asyncH(async (_req, res) => {
    const rows = await query(
      `SELECT a.id, a.status, a.match_score, a.applied_at, u.name AS student, j.title AS job, c.name AS company FROM applications a JOIN users u ON u.id=a.student_id JOIN jobs j ON j.id=a.job_id JOIN companies c ON c.id=j.company_id ORDER BY a.applied_at DESC LIMIT 200`,
    );
    ok(res, {
      applications: rows.map((r) => ({
        id: r.id,
        status: r.status,
        matchScore: r.match_score,
        appliedAt: r.applied_at,
        student: r.student,
        job: r.job,
        company: r.company,
      })),
    });
  }),
);

// ---------- Permission matrix ----------
router.get(
  "/permissions",
  asyncH(async (_req, res) => {
    const rows = await query("SELECT role, permission, enabled FROM role_permissions");
    const out: Record<string, Record<string, boolean>> = {};
    for (const r of rows) {
      if (!out[r.role]) out[r.role] = {};
      out[r.role][r.permission] = !!r.enabled;
    }
    ok(res, { permissions: out });
  }),
);

router.patch(
  "/permissions",
  validate(
    z.object({
      role: z.enum(["student", "hr", "placement", "admin"]),
      permission: z.string().trim().min(1).max(100),
      enabled: z.boolean(),
    }),
  ),
  asyncH(async (req, res) => {
    const { role, permission, enabled } = req.body;
    await query(
      "INSERT INTO role_permissions (role, permission, enabled) VALUES (?,?,?) ON DUPLICATE KEY UPDATE enabled=VALUES(enabled)",
      [role, permission, enabled ? 1 : 0],
    );
    await audit(req, "admin.permission_toggle", "permission", null, `${role}:${permission}=${enabled}`);
    ok(res, { role, permission, enabled });
  }),
);

// ---------- Error logs (observability) ----------
function shapeErrorLog(r: any) {
  return {
    id: r.id,
    source: r.source,
    level: r.level,
    message: r.message,
    stack: r.stack,
    path: r.path,
    method: r.method,
    status: r.status,
    requestId: r.request_id,
    userId: r.user_id,
    user: r.user_email,
    role: r.user_role,
    userAgent: r.user_agent,
    ip: r.ip_address,
    createdAt: r.created_at,
  };
}

router.get(
  ["/error-logs", "/errors", "/observability/errors", "/errorLogs"],
  asyncH(async (req, res) => {
    const { page, limit, offset } = pageParams(req.query, 30);
    const qp = req.query as any;
    const where: string[] = [],
      params: any[] = [];
    if (qp.source) {
      where.push("e.source = ?");
      params.push(String(qp.source).slice(0, 20));
    }
    if (qp.level) {
      where.push("e.level = ?");
      params.push(String(qp.level).slice(0, 10));
    }
    if (qp.q) {
      where.push("(e.message LIKE ? OR e.path LIKE ?)");
      const l = `%${escapeLike(String(qp.q).slice(0, 80))}%`;
      params.push(l, l);
    }
    const w = where.length ? "WHERE " + where.join(" AND ") : "";
    const total = (await one(`SELECT COUNT(*) AS n FROM error_logs e ${w}`, params)).n;
    const rows = await query(
      `SELECT e.*, u.email AS user_email, u.role AS user_role FROM error_logs e LEFT JOIN users u ON u.id = e.user_id ${w} ORDER BY e.id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );
    const logs = rows.map(shapeErrorLog);
    ok(res, { total, page, limit, logs, errors: logs });
  }),
);

router.get(
  ["/error-logs/:id", "/errors/:id"],
  idParam(),
  asyncH(async (req, res) => {
    const r = await one(
      "SELECT e.*, u.email AS user_email, u.role AS user_role FROM error_logs e LEFT JOIN users u ON u.id = e.user_id WHERE e.id = ?",
      [req.params.id],
    );
    if (!r) throw new HttpError(404, "Error log not found");
    const log = shapeErrorLog(r);
    ok(res, { log, error: log });
  }),
);

router.delete(
  ["/error-logs/:id", "/errors/:id"],
  idParam(),
  asyncH(async (req, res) => {
    const r = await query("DELETE FROM error_logs WHERE id = ?", [req.params.id]);
    if (!r.affectedRows) throw new HttpError(404, "Error log not found");
    await audit(req, "admin.error_log_delete", "error_log", req.params.id);
    ok(res, { message: "Deleted" });
  }),
);

export default router;
