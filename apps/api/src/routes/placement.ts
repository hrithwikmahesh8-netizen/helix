import { Router } from "express";
import {
  z,
  validate,
  idParam,
  optStr,
  optNum,
  optInt,
  strList,
  dateTimeStr,
} from "../middleware/validate.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { query, one, withTx } from "../db/pool.js";
import { asyncH, ok, HttpError, parseJson, toJson, escapeLike } from "../utils/helpers.js";
import { notify, notifyMany } from "../services/notify.js";
import { audit } from "../services/audit.js";

const router = Router();
router.use(authenticate);
const staff = requireRole("placement", "admin");
const sqlDt = (s) => new Date(s).toISOString().slice(0, 19).replace("T", " ");

// ---------- helpers ----------
function studentEligibility(drive, sp) {
  const checks: any[] = [];
  if (drive.min_cgpa != null)
    checks.push({
      label: "Minimum CGPA",
      required: drive.min_cgpa,
      actual: sp?.cgpa ?? "not provided",
      ok: sp?.cgpa != null && Number(sp.cgpa) >= Number(drive.min_cgpa),
    });
  const deps = parseJson(drive.eligible_departments, []);
  if (deps.length)
    checks.push({
      label: "Department",
      required: deps.join(", "),
      actual: sp?.department || "not provided",
      ok: !!sp?.department && deps.some((d) => d.toLowerCase() === sp.department.toLowerCase()),
    });
  const yrs = parseJson(drive.eligible_years, []).map(Number);
  if (yrs.length)
    checks.push({
      label: "Graduation year",
      required: yrs.join(", "),
      actual: sp?.graduation_year || "not provided",
      ok: !!sp?.graduation_year && yrs.includes(Number(sp.graduation_year)),
    });
  return { eligible: checks.every((c) => c.ok), checks };
}
const shapeDrive = (d) => ({
  id: d.id,
  title: d.title,
  description: d.description,
  venue: d.venue,
  date: d.drive_date,
  minCgpa: d.min_cgpa,
  eligibleDepartments: parseJson(d.eligible_departments, []),
  eligibleYears: parseJson(d.eligible_years, []),
  status: d.status,
  createdAt: d.created_at,
});
const shapeFair = (f) => ({
  id: f.id,
  title: f.title,
  description: f.description,
  venue: f.venue,
  date: f.fair_date,
  status: f.status,
});

// ======================= DRIVES =======================
const driveSchema = z.object({
  title: z.string().trim().min(3).max(200),
  description: optStr(4000),
  venue: optStr(200),
  date: dateTimeStr,
  minCgpa: optNum(0, 10),
  eligibleDepartments: strList(20, 80).default([]),
  eligibleYears: z.array(z.coerce.number().int().min(2000).max(2100)).max(10).default([]),
  status: z.enum(["upcoming", "ongoing", "completed", "cancelled"]).optional(),
  companyIds: z.array(z.coerce.number().int().positive()).max(100).optional(),
  jobIds: z.array(z.coerce.number().int().positive()).max(200).optional(),
});

async function syncDriveLinks(q, driveId, b) {
  if (b.companyIds) {
    await q("DELETE FROM drive_companies WHERE drive_id = ?", [driveId]);
    for (const cid of b.companyIds)
      await q(
        "INSERT IGNORE INTO drive_companies (drive_id, company_id) SELECT ?, id FROM companies WHERE id = ? AND verification_status = ?",
        [driveId, cid, "approved"],
      );
  }
  if (b.jobIds) {
    await q("UPDATE jobs SET drive_id = NULL WHERE drive_id = ?", [driveId]);
    if (b.jobIds.length)
      await q("UPDATE jobs SET drive_id = ? WHERE id IN (?)", [driveId, b.jobIds]);
  }
}

router.get(
  "/drives",
  asyncH(async (req, res) => {
    const rows = await query(
      `SELECT d.*, (SELECT COUNT(*) FROM drive_registrations r WHERE r.drive_id = d.id) AS registered, (SELECT COUNT(*) FROM drive_registrations r WHERE r.drive_id = d.id AND r.attended = 1) AS attended FROM placement_drives d ORDER BY d.drive_date DESC LIMIT 200`,
    );
    let mine = new Map(),
      sp = null;
    if (req.user.role === "student") {
      sp = await one("SELECT * FROM student_profiles WHERE user_id = ?", [req.user.id]);
      mine = new Map(
        (
          await query(
            "SELECT drive_id, attended, result FROM drive_registrations WHERE student_id = ?",
            [req.user.id],
          )
        ).map((r) => [r.drive_id, r]),
      );
    }
    const comps = await query(
      "SELECT dc.drive_id, c.id, c.name FROM drive_companies dc JOIN companies c ON c.id = dc.company_id",
    );
    ok(res, {
      drives: rows.map((d) => {
        const base = {
          ...shapeDrive(d),
          registered: d.registered,
          attended: d.attended,
          companies: comps
            .filter((c) => c.drive_id === d.id)
            .map((c) => ({ id: c.id, name: c.name })),
        };
        if (req.user.role === "student") {
          const e = studentEligibility(d, sp);
          return {
            ...base,
            eligible: e.eligible,
            eligibility: e.checks,
            registration: mine.get(d.id)
              ? {
                  attended: mine.get(d.id).attended === null ? null : !!mine.get(d.id).attended,
                  result: mine.get(d.id).result,
                }
              : null,
          };
        }
        return base;
      }),
    });
  }),
);

router.get(
  "/drives/:id",
  idParam(),
  asyncH(async (req, res) => {
    const d = await one("SELECT * FROM placement_drives WHERE id = ?", [req.params.id]);
    if (!d) throw new HttpError(404, "Drive not found");
    const out: any = { drive: shapeDrive(d) };
    out.companies = await query(
      "SELECT c.id, c.name FROM drive_companies dc JOIN companies c ON c.id = dc.company_id WHERE dc.drive_id = ?",
      [d.id],
    );
    out.jobs = await query(
      "SELECT j.id, j.title, c.name AS company FROM jobs j JOIN companies c ON c.id = j.company_id WHERE j.drive_id = ?",
      [d.id],
    );
    if (["placement", "admin"].includes(req.user.role)) {
      out.registrations = (
        await query(
          `SELECT r.student_id, r.attended, r.result, u.name, u.email, sp.department, sp.cgpa, sp.graduation_year FROM drive_registrations r
       JOIN users u ON u.id = r.student_id LEFT JOIN student_profiles sp ON sp.user_id = r.student_id WHERE r.drive_id = ? ORDER BY u.name`,
          [d.id],
        )
      ).map((r) => ({
        studentId: r.student_id,
        name: r.name,
        email: r.email,
        department: r.department,
        cgpa: r.cgpa,
        graduationYear: r.graduation_year,
        attended: r.attended === null ? null : !!r.attended,
        result: r.result,
      }));
      const students = await query(
        `SELECT u.id, u.name, u.email, sp.department, sp.cgpa, sp.graduation_year, sp.degree FROM users u JOIN student_profiles sp ON sp.user_id = u.id WHERE u.role='student' AND u.status='active'`,
      );
      out.eligibleStudents = students
        .filter(
          (s) =>
            studentEligibility(d, {
              cgpa: s.cgpa,
              department: s.department,
              graduation_year: s.graduation_year,
            }).eligible,
        )
        .map((s) => ({
          id: s.id,
          name: s.name,
          email: s.email,
          department: s.department,
          cgpa: s.cgpa,
          graduationYear: s.graduation_year,
        }));
    }
    ok(res, out);
  }),
);

router.post(
  "/drives",
  staff,
  validate(driveSchema),
  asyncH(async (req, res) => {
    const b = req.body;
    const id = await withTx(async (q) => {
      const r = await q(
        "INSERT INTO placement_drives (title, description, venue, drive_date, min_cgpa, eligible_departments, eligible_years, status, created_by) VALUES (?,?,?,?,?,?,?,?,?)",
        [
          b.title,
          b.description ?? null,
          b.venue ?? null,
          sqlDt(b.date),
          b.minCgpa ?? null,
          toJson(b.eligibleDepartments),
          toJson(b.eligibleYears),
          b.status || "upcoming",
          req.user.id,
        ],
      );
      await syncDriveLinks(q, r.insertId, b);
      const studs = await q("SELECT id FROM users WHERE role='student' AND status='active'");
      await notifyMany(
        studs.map((s) => s.id),
        "New placement drive",
        `${b.title} on ${new Date(b.date).toDateString()}`,
        "drive",
        "/student/events",
        q,
      );
      await q(
        "INSERT INTO announcements (title, body, audience, created_by) VALUES (?,?,?,?)",
        [
          `Drive announced: ${b.title}`,
          `${b.venue ?? "TBA"} · ${new Date(b.date).toDateString()}`,
          "all",
          req.user.id,
        ],
      );
      return r.insertId;
    });
    await audit(req, "drive.create", "drive", id, b.title);
    ok(res, { id }, 201);
  }),
);

router.put(
  "/drives/:id",
  staff,
  idParam(),
  validate(driveSchema),
  asyncH(async (req, res) => {
    const b = req.body;
    const cur = await one("SELECT id FROM placement_drives WHERE id = ?", [req.params.id]);
    if (!cur) throw new HttpError(404, "Drive not found");
    await withTx(async (q) => {
      await q(
        "UPDATE placement_drives SET title=?, description=?, venue=?, drive_date=?, min_cgpa=?, eligible_departments=?, eligible_years=?, status=COALESCE(?, status) WHERE id=?",
        [
          b.title,
          b.description ?? null,
          b.venue ?? null,
          sqlDt(b.date),
          b.minCgpa ?? null,
          toJson(b.eligibleDepartments),
          toJson(b.eligibleYears),
          b.status ?? null,
          cur.id,
        ],
      );
      await syncDriveLinks(q, cur.id, b);
    });
    await audit(req, "drive.update", "drive", cur.id);
    ok(res, { message: "Drive updated" });
  }),
);

router.delete(
  "/drives/:id",
  staff,
  idParam(),
  asyncH(async (req, res) => {
    const r = await query("DELETE FROM placement_drives WHERE id = ?", [req.params.id]);
    if (!r.affectedRows) throw new HttpError(404, "Drive not found");
    await audit(req, "drive.delete", "drive", req.params.id);
    ok(res, { message: "Drive deleted" });
  }),
);

router.post(
  "/drives/:id/register",
  requireRole("student"),
  idParam(),
  asyncH(async (req, res) => {
    const d = await one("SELECT * FROM placement_drives WHERE id = ?", [req.params.id]);
    if (!d) throw new HttpError(404, "Drive not found");
    if (d.status !== "upcoming")
      throw new HttpError(400, `Registration is closed (drive is ${d.status})`);
    if (new Date(d.drive_date) < new Date())
      throw new HttpError(400, "This drive has already started or passed");
    const sp = await one("SELECT * FROM student_profiles WHERE user_id = ?", [req.user.id]);
    const e = studentEligibility(d, sp);
    if (!e.eligible)
      throw new HttpError(
        422,
        "You do not meet the eligibility requirements for this drive",
        e.checks.filter((c) => !c.ok),
      );
    const dup = await one(
      "SELECT id FROM drive_registrations WHERE drive_id = ? AND student_id = ?",
      [d.id, req.user.id],
    );
    if (dup) throw new HttpError(409, "You are already registered for this drive");
    await query("INSERT INTO drive_registrations (drive_id, student_id) VALUES (?,?)", [
      d.id,
      req.user.id,
    ]);
    await notify(
      req.user.id,
      "Registered for drive",
      `You are registered for ${d.title}.`,
      "drive",
      "/student/events",
    );
    await audit(req, "drive.register", "drive", d.id);
    ok(res, { message: "Registered" }, 201);
  }),
);
router.delete(
  "/drives/:id/register",
  requireRole("student"),
  idParam(),
  asyncH(async (req, res) => {
    const r = await query(
      "DELETE r FROM drive_registrations r JOIN placement_drives d ON d.id = r.drive_id WHERE r.drive_id = ? AND r.student_id = ? AND d.status = ?",
      [req.params.id, req.user.id, "upcoming"],
    );
    if (!r.affectedRows) throw new HttpError(404, "No active registration found");
    ok(res, { message: "Registration cancelled" });
  }),
);
router.patch(
  "/drives/:id/registrations/:studentId",
  staff,
  idParam(),
  idParam("studentId"),
  validate(
    z.object({
      attended: z.boolean().optional(),
      result: z.enum(["pending", "selected", "rejected"]).optional(),
    }),
  ),
  asyncH(async (req, res) => {
    const r = await query(
      "UPDATE drive_registrations SET attended = COALESCE(?, attended), result = COALESCE(?, result) WHERE drive_id = ? AND student_id = ?",
      [
        req.body.attended === undefined ? null : req.body.attended ? 1 : 0,
        req.body.result ?? null,
        req.params.id,
        req.params.studentId,
      ],
    );
    if (!r.affectedRows) throw new HttpError(404, "Registration not found");
    if (req.body.result === "selected")
      await notify(
        req.params.studentId,
        "Drive result",
        "You were selected in a placement drive. Congratulations!",
        "result",
        "/student/events",
      );
    await audit(
      req,
      "drive.registration_update",
      "drive",
      req.params.id,
      `student=${req.params.studentId}`,
    );
    ok(res, { message: "Updated" });
  }),
);

// ======================= JOB FAIRS =======================
const fairSchema = z.object({
  title: z.string().trim().min(3).max(200),
  description: optStr(4000),
  venue: z.string().trim().min(2).max(200),
  date: dateTimeStr,
  status: z.enum(["upcoming", "ongoing", "completed", "cancelled"]).optional(),
  companyIds: z.array(z.coerce.number().int().positive()).max(200).optional(),
});

router.get(
  "/fairs",
  asyncH(async (req, res) => {
    const rows = await query(
      "SELECT f.*, (SELECT COUNT(*) FROM job_fair_registrations r WHERE r.fair_id = f.id) AS registered, (SELECT COUNT(*) FROM job_fair_registrations r WHERE r.fair_id = f.id AND r.attended = 1) AS attended FROM job_fairs f ORDER BY f.fair_date DESC LIMIT 100",
    );
    const comps = await query(
      "SELECT jc.fair_id, c.id, c.name FROM job_fair_companies jc JOIN companies c ON c.id = jc.company_id",
    );
    const mine =
      req.user.role === "student"
        ? new Map(
            (
              await query(
                "SELECT fair_id, attended FROM job_fair_registrations WHERE student_id = ?",
                [req.user.id],
              )
            ).map((r) => [r.fair_id, r]),
          )
        : new Map();
    ok(res, {
      fairs: rows.map((f) => ({
        ...shapeFair(f),
        registered: f.registered,
        attended: f.attended,
        companyCount: comps.filter((c) => c.fair_id === f.id).length,
        companies: comps.filter((c) => c.fair_id === f.id).map((c) => ({ id: c.id, name: c.name })),
        registration: mine.get(f.id)
          ? { attended: mine.get(f.id).attended === null ? null : !!mine.get(f.id).attended }
          : null,
      })),
    });
  }),
);
router.get(
  "/fairs/:id/registrations",
  staff,
  idParam(),
  asyncH(async (req, res) => {
    const rows = await query(
      `SELECT r.student_id, r.attended, u.name, u.email, sp.department, sp.cgpa FROM job_fair_registrations r JOIN users u ON u.id = r.student_id LEFT JOIN student_profiles sp ON sp.user_id = u.id WHERE r.fair_id = ? ORDER BY u.name`,
      [req.params.id],
    );
    ok(res, {
      registrations: rows.map((r) => ({
        studentId: r.student_id,
        name: r.name,
        email: r.email,
        department: r.department,
        cgpa: r.cgpa,
        attended: r.attended === null ? null : !!r.attended,
      })),
    });
  }),
);
router.post(
  "/fairs",
  staff,
  validate(fairSchema),
  asyncH(async (req, res) => {
    const b = req.body;
    const id = await withTx(async (q) => {
      const r = await q(
        "INSERT INTO job_fairs (title, description, venue, fair_date, status, created_by) VALUES (?,?,?,?,?,?)",
        [
          b.title,
          b.description ?? null,
          b.venue,
          sqlDt(b.date),
          b.status || "upcoming",
          req.user.id,
        ],
      );
      for (const cid of b.companyIds || [])
        await q(
          "INSERT IGNORE INTO job_fair_companies (fair_id, company_id) SELECT ?, id FROM companies WHERE id = ? AND verification_status = ?",
          [r.insertId, cid, "approved"],
        );
      const studs = await q("SELECT id FROM users WHERE role='student' AND status='active'");
      await notifyMany(
        studs.map((s) => s.id),
        "New job fair",
        `${b.title} on ${new Date(b.date).toDateString()} at ${b.venue}`,
        "drive",
        "/student/events",
        q,
      );
      await q(
        "INSERT INTO announcements (title, body, audience, created_by) VALUES (?,?,?,?)",
        [
          `Job Fair announced: ${b.title}`,
          `${b.venue} · ${new Date(b.date).toDateString()}`,
          "all",
          req.user.id,
        ],
      );
      return r.insertId;
    });
    await audit(req, "fair.create", "job_fair", id, b.title);
    ok(res, { id }, 201);
  }),
);
router.put(
  "/fairs/:id",
  staff,
  idParam(),
  validate(fairSchema),
  asyncH(async (req, res) => {
    const b = req.body;
    const cur = await one("SELECT id FROM job_fairs WHERE id = ?", [req.params.id]);
    if (!cur) throw new HttpError(404, "Job fair not found");
    await withTx(async (q) => {
      await q(
        "UPDATE job_fairs SET title=?, description=?, venue=?, fair_date=?, status=COALESCE(?, status) WHERE id=?",
        [b.title, b.description ?? null, b.venue, sqlDt(b.date), b.status ?? null, cur.id],
      );
      if (b.companyIds) {
        await q("DELETE FROM job_fair_companies WHERE fair_id = ?", [cur.id]);
        for (const cid of b.companyIds)
          await q(
            "INSERT IGNORE INTO job_fair_companies (fair_id, company_id) SELECT ?, id FROM companies WHERE id = ? AND verification_status = ?",
            [cur.id, cid, "approved"],
          );
      }
    });
    await audit(req, "fair.update", "job_fair", cur.id);
    ok(res, { message: "Job fair updated" });
  }),
);
router.delete(
  "/fairs/:id",
  staff,
  idParam(),
  asyncH(async (req, res) => {
    const r = await query("DELETE FROM job_fairs WHERE id = ?", [req.params.id]);
    if (!r.affectedRows) throw new HttpError(404, "Job fair not found");
    await audit(req, "fair.delete", "job_fair", req.params.id);
    ok(res, { message: "Job fair deleted" });
  }),
);
router.post(
  "/fairs/:id/register",
  requireRole("student"),
  idParam(),
  asyncH(async (req, res) => {
    const f = await one("SELECT * FROM job_fairs WHERE id = ?", [req.params.id]);
    if (!f) throw new HttpError(404, "Job fair not found");
    if (f.status !== "upcoming" || new Date(f.fair_date) < new Date())
      throw new HttpError(400, "Registration is closed for this job fair");
    const dup = await one(
      "SELECT id FROM job_fair_registrations WHERE fair_id = ? AND student_id = ?",
      [f.id, req.user.id],
    );
    if (dup) throw new HttpError(409, "You are already registered for this job fair");
    await query("INSERT INTO job_fair_registrations (fair_id, student_id) VALUES (?,?)", [
      f.id,
      req.user.id,
    ]);
    await notify(
      req.user.id,
      "Registered for job fair",
      `You are registered for ${f.title} at ${f.venue}.`,
      "fair",
      "/student/events",
    );
    ok(res, { message: "Registered" }, 201);
  }),
);
router.delete(
  "/fairs/:id/register",
  requireRole("student"),
  idParam(),
  asyncH(async (req, res) => {
    const r = await query(
      "DELETE r FROM job_fair_registrations r JOIN job_fairs f ON f.id = r.fair_id WHERE r.fair_id = ? AND r.student_id = ? AND f.status = ?",
      [req.params.id, req.user.id, "upcoming"],
    );
    if (!r.affectedRows) throw new HttpError(404, "No active registration found");
    ok(res, { message: "Registration cancelled" });
  }),
);
router.patch(
  "/fairs/:id/registrations/:studentId",
  staff,
  idParam(),
  idParam("studentId"),
  validate(z.object({ attended: z.boolean() })),
  asyncH(async (req, res) => {
    const r = await query(
      "UPDATE job_fair_registrations SET attended = ? WHERE fair_id = ? AND student_id = ?",
      [req.body.attended ? 1 : 0, req.params.id, req.params.studentId],
    );
    if (!r.affectedRows) throw new HttpError(404, "Registration not found");
    ok(res, { message: "Attendance recorded" });
  }),
);

// ======================= RESULTS =======================
router.get(
  "/results",
  staff,
  asyncH(async (_req, res) => {
    const rows = await query(
      `SELECT pr.*, u.name AS student_name, sp.department, sp.graduation_year, c.name AS company_name, j.title AS job_title FROM placement_results pr
     JOIN users u ON u.id = pr.student_id LEFT JOIN student_profiles sp ON sp.user_id = pr.student_id JOIN companies c ON c.id = pr.company_id LEFT JOIN jobs j ON j.id = pr.job_id ORDER BY pr.updated_at DESC LIMIT 500`,
    );
    ok(res, {
      results: rows.map((r) => ({
        id: r.id,
        studentId: r.student_id,
        studentName: r.student_name,
        department: r.department,
        graduationYear: r.graduation_year,
        companyId: r.company_id,
        companyName: r.company_name,
        jobTitle: r.job_title,
        result: r.result,
        packageLpa: r.package_lpa,
        updatedAt: r.updated_at,
      })),
    });
  }),
);
router.post(
  "/results",
  staff,
  validate(
    z.object({
      studentId: z.coerce.number().int().positive(),
      companyId: z.coerce.number().int().positive(),
      jobId: z.coerce.number().int().positive().optional(),
      driveId: z.coerce.number().int().positive().optional(),
      result: z.enum(["selected", "offered", "joined", "declined"]),
      packageLpa: optNum(0, 1000),
    }),
  ),
  asyncH(async (req, res) => {
    const b = req.body;
    const s = await one("SELECT id FROM users WHERE id = ? AND role = 'student'", [b.studentId]);
    const c = await one(
      "SELECT id FROM companies WHERE id = ? AND verification_status = 'approved'",
      [b.companyId],
    );
    if (!s || !c) throw new HttpError(400, "Unknown student or unapproved company");
    await query(
      `INSERT INTO placement_results (student_id, company_id, job_id, drive_id, result, package_lpa, recorded_by) VALUES (?,?,?,?,?,?,?)
    ON DUPLICATE KEY UPDATE result = VALUES(result), package_lpa = VALUES(package_lpa), job_id = COALESCE(VALUES(job_id), job_id), drive_id = COALESCE(VALUES(drive_id), drive_id), recorded_by = VALUES(recorded_by)`,
      [
        b.studentId,
        b.companyId,
        b.jobId ?? null,
        b.driveId ?? null,
        b.result,
        b.packageLpa ?? null,
        req.user.id,
      ],
    );
    await notify(
      b.studentId,
      "Placement update",
      `Your placement status was updated to "${b.result}".`,
      "result",
      "/student/applications",
    );
    await audit(
      req,
      "result.record",
      "placement_result",
      null,
      `student=${b.studentId} company=${b.companyId} ${b.result}`,
    );
    ok(res, { message: "Result recorded" }, 201);
  }),
);
router.delete(
  "/results/:id",
  staff,
  idParam(),
  asyncH(async (req, res) => {
    const r = await query("DELETE FROM placement_results WHERE id = ?", [req.params.id]);
    if (!r.affectedRows) throw new HttpError(404, "Result not found");
    ok(res, { message: "Result deleted" });
  }),
);

// Interview attendance tracking for the placement cell
router.get(
  "/interviews",
  staff,
  asyncH(async (_req, res) => {
    const rows = await query(
      `SELECT i.*, u.name AS student_name, j.title AS job_title, c.name AS company_name FROM interviews i JOIN applications a ON a.id = i.application_id
     JOIN users u ON u.id = a.student_id JOIN jobs j ON j.id = a.job_id JOIN companies c ON c.id = j.company_id ORDER BY i.scheduled_at DESC LIMIT 300`,
    );
    ok(res, {
      interviews: rows.map((r) => ({
        id: r.id,
        studentName: r.student_name,
        jobTitle: r.job_title,
        companyName: r.company_name,
        scheduledAt: r.scheduled_at,
        mode: r.mode,
        status: r.status,
        attended: r.attended === null ? null : !!r.attended,
      })),
    });
  }),
);

// Companies list (used when attaching companies to drives/fairs)
router.get(
  "/companies",
  staff,
  asyncH(async (_req, res) =>
    ok(res, {
      companies: await query(
        "SELECT id, name, industry FROM companies WHERE verification_status = 'approved' ORDER BY name",
      ),
    }),
  ),
);
router.get(
  "/students",
  staff,
  asyncH(async (req, res) => {
    const q = req.query.q ? `%${escapeLike(String(req.query.q).slice(0, 80))}%` : null;
    const rows = await query(
      `SELECT u.id, u.name, u.email, sp.department, sp.degree, sp.cgpa, sp.graduation_year FROM users u JOIN student_profiles sp ON sp.user_id = u.id
     WHERE u.role='student' AND u.status='active' ${q ? "AND (u.name LIKE ? OR u.email LIKE ?)" : ""} ORDER BY u.name LIMIT 200`,
      q ? [q, q] : [],
    );
    ok(res, {
      students: rows.map((r) => ({
        id: r.id,
        name: r.name,
        email: r.email,
        department: r.department,
        degree: r.degree,
        cgpa: r.cgpa,
        graduationYear: r.graduation_year,
      })),
    });
  }),
);

// ======================= ANALYTICS & CSV =======================
router.get(
  "/analytics",
  staff,
  asyncH(async (_req, res) => ok(res, await placementAnalytics())),
);

export async function placementAnalytics() {
  const totals = await one(`SELECT
    (SELECT COUNT(*) FROM users WHERE role='student' AND status='active') AS students,
    (SELECT COUNT(DISTINCT student_id) FROM placement_results WHERE result IN ('selected','offered','joined')) AS placed,
    (SELECT COUNT(*) FROM companies WHERE verification_status='approved') AS companies,
    (SELECT COUNT(*) FROM jobs WHERE status='open') AS open_jobs,
    (SELECT COUNT(*) FROM applications) AS applications,
    (SELECT COUNT(*) FROM interviews) AS interviews,
    (SELECT COUNT(*) FROM interviews WHERE attended = 1) AS interviews_attended,
    (SELECT COUNT(*) FROM placement_drives) AS drives,
    (SELECT COUNT(*) FROM job_fairs) AS fairs,
    (SELECT ROUND(AVG(package_lpa),2) FROM placement_results WHERE package_lpa IS NOT NULL) AS avg_package,
    (SELECT MAX(package_lpa) FROM placement_results) AS max_package`);
  const byDept = await query(
    `SELECT COALESCE(sp.department,'Unspecified') AS department, COUNT(DISTINCT u.id) AS students,
       COUNT(DISTINCT CASE WHEN pr.result IN ('selected','offered','joined') THEN pr.student_id END) AS placed
     FROM users u JOIN student_profiles sp ON sp.user_id = u.id LEFT JOIN placement_results pr ON pr.student_id = u.id
     WHERE u.role='student' AND u.status='active' GROUP BY COALESCE(sp.department,'Unspecified') ORDER BY students DESC`,
  );
  const byCompany = await query(
    `SELECT c.name AS company, COUNT(*) AS placed, ROUND(AVG(pr.package_lpa),2) AS avg_package FROM placement_results pr JOIN companies c ON c.id = pr.company_id
     WHERE pr.result IN ('selected','offered','joined') GROUP BY c.id, c.name ORDER BY placed DESC LIMIT 15`,
  );
  const byYear = await query(
    `SELECT sp.graduation_year AS year, COUNT(DISTINCT u.id) AS students,
       COUNT(DISTINCT CASE WHEN pr.result IN ('selected','offered','joined') THEN pr.student_id END) AS placed
     FROM users u JOIN student_profiles sp ON sp.user_id = u.id LEFT JOIN placement_results pr ON pr.student_id = u.id
     WHERE u.role='student' AND u.status='active' AND sp.graduation_year IS NOT NULL GROUP BY sp.graduation_year ORDER BY sp.graduation_year`,
  );
  const funnel = await query("SELECT status, COUNT(*) AS n FROM applications GROUP BY status");
  return { totals, byDepartment: byDept, byCompany, byYear, applicationFunnel: funnel };
}

const csvCell = (v) => {
  if (v === null || v === undefined) return "";
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // neutralise spreadsheet formula injection
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (rows, cols) =>
  [
    cols.map((c) => c.label).join(","),
    ...rows.map((r) => cols.map((c) => csvCell(r[c.key])).join(",")),
  ].join("\r\n");

const REPORTS = {
  students: {
    sql: `SELECT u.name, u.email, sp.roll_no, sp.department, sp.degree, sp.cgpa, sp.graduation_year,
      (SELECT COUNT(*) FROM applications a WHERE a.student_id = u.id) AS applications,
      (SELECT GROUP_CONCAT(DISTINCT c.name SEPARATOR '; ') FROM placement_results pr JOIN companies c ON c.id = pr.company_id WHERE pr.student_id = u.id AND pr.result IN ('selected','offered','joined')) AS placed_at
    FROM users u JOIN student_profiles sp ON sp.user_id = u.id WHERE u.role='student' ORDER BY u.name`,
    cols: [
      ["name", "Name"],
      ["email", "Email"],
      ["roll_no", "Roll No"],
      ["department", "Department"],
      ["degree", "Degree"],
      ["cgpa", "CGPA"],
      ["graduation_year", "Graduation Year"],
      ["applications", "Applications"],
      ["placed_at", "Placed At"],
    ],
  },
  applications: {
    sql: `SELECT u.name AS student, j.title AS job, c.name AS company, a.status, a.match_score, a.applied_at FROM applications a JOIN users u ON u.id=a.student_id JOIN jobs j ON j.id=a.job_id JOIN companies c ON c.id=j.company_id ORDER BY a.applied_at DESC`,
    cols: [
      ["student", "Student"],
      ["job", "Job"],
      ["company", "Company"],
      ["status", "Status"],
      ["match_score", "Match Score"],
      ["applied_at", "Applied At"],
    ],
  },
  placements: {
    sql: `SELECT u.name AS student, sp.department, sp.graduation_year, c.name AS company, j.title AS job, pr.result, pr.package_lpa FROM placement_results pr JOIN users u ON u.id=pr.student_id LEFT JOIN student_profiles sp ON sp.user_id=u.id JOIN companies c ON c.id=pr.company_id LEFT JOIN jobs j ON j.id=pr.job_id ORDER BY c.name, u.name`,
    cols: [
      ["student", "Student"],
      ["department", "Department"],
      ["graduation_year", "Graduation Year"],
      ["company", "Company"],
      ["job", "Job"],
      ["result", "Result"],
      ["package_lpa", "Package (LPA)"],
    ],
  },
  "drive-registrations": {
    sql: `SELECT d.title AS drive, u.name AS student, u.email, sp.department, sp.cgpa, r.attended, r.result FROM drive_registrations r JOIN placement_drives d ON d.id=r.drive_id JOIN users u ON u.id=r.student_id LEFT JOIN student_profiles sp ON sp.user_id=u.id ORDER BY d.drive_date DESC, u.name`,
    cols: [
      ["drive", "Drive"],
      ["student", "Student"],
      ["email", "Email"],
      ["department", "Department"],
      ["cgpa", "CGPA"],
      ["attended", "Attended"],
      ["result", "Result"],
    ],
  },
};
router.get(
  "/reports/:type.csv",
  staff,
  asyncH(async (req, res) => {
    const rep = REPORTS[req.params.type];
    if (!rep) throw new HttpError(404, "Unknown report type");
    const rows = (await query(rep.sql)).map((r) => ({
      ...r,
      attended:
        r.attended === null ? "" : r.attended === undefined ? undefined : r.attended ? "Yes" : "No",
    }));
    await audit(req, "report.download", "report", null, req.params.type);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${req.params.type}-${new Date().toISOString().slice(0, 10)}.csv"`,
    );
    res.send(
      "\ufeff" +
        toCsv(
          rows,
          rep.cols.map(([key, label]) => ({ key, label })),
        ),
    );
  }),
);

export default router;
