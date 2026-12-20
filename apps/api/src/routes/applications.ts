import { Router } from "express";
import { z, validate, idParam, optStr, dateTimeStr } from "../middleware/validate.js";
import { authenticate, requireRole, requireApprovedCompany } from "../middleware/auth.js";
import { query, one, withTx } from "../db/pool.js";
import { asyncH, ok, HttpError, toJson, parseJson } from "../utils/helpers.js";
import { idempotency } from "../middleware/idempotency.js";
import { loadStudentContext } from "../services/studentContext.js";
import { getJob, corpusTexts, matchForJob } from "../services/jobService.js";
import { notify } from "../services/notify.js";
import { audit } from "../services/audit.js";

const router = Router();
router.use(authenticate);

export const STATUSES = [
  "Applied",
  "Under Review",
  "Shortlisted",
  "Interview Scheduled",
  "Selected",
  "Rejected",
];
export const TRANSITIONS = {
  Applied: ["Under Review", "Shortlisted", "Rejected"],
  "Under Review": ["Shortlisted", "Rejected"],
  Shortlisted: ["Interview Scheduled", "Selected", "Rejected", "Under Review"],
  "Interview Scheduled": ["Selected", "Rejected", "Shortlisted"],
  Selected: [],
  Rejected: [],
};

// ---------- Student: apply ----------
router.post(
  "/",
  requireRole("student"),
  idempotency(),
  validate(
    z.object({
      jobId: z.coerce.number().int().positive(),
      resumeId: z.coerce.number().int().positive().optional(),
      coverNote: optStr(1000),
    }),
  ),
  asyncH(async (req, res) => {
    const { jobId, resumeId, coverNote } = req.body;
    const job = await getJob(jobId);
    if (!job) throw new HttpError(404, "Job not found");
    if (job.status !== "open") throw new HttpError(400, "This job is closed");
    if (job.deadline < new Date().toISOString().slice(0, 10))
      throw new HttpError(400, "The application deadline has passed");

    const dup = await one("SELECT id FROM applications WHERE job_id = ? AND student_id = ?", [
      jobId,
      req.user.id,
    ]);
    if (dup) throw new HttpError(409, "You have already applied to this job");

    if (resumeId) {
      const own = await one(
        "SELECT r.id FROM resumes r JOIN resume_analyses ra ON ra.resume_id = r.id WHERE r.id = ? AND r.student_id = ? AND ra.status = ?",
        [resumeId, req.user.id, "ok"],
      );
      if (!own) throw new HttpError(400, "Selected resume not found or could not be read");
    }
    const ctx = await loadStudentContext(req.user.id, resumeId || null);
    if (!ctx.resumeId) throw new HttpError(400, "Upload and analyse a resume before applying");

    const m = matchForJob(ctx.student, job, await corpusTexts());
    if (!m.eligible) {
      throw new HttpError(
        422,
        "You do not meet the eligibility requirements for this job",
        m.eligibility.filter((e) => !e.ok),
      );
    }
    const appId = await withTx(async (q) => {
      const r = await q(
        "INSERT INTO applications (job_id, student_id, resume_id, cover_note, status, match_score, eligible, match_json) VALUES (?,?,?,?,?,?,?,?)",
        [
          jobId,
          req.user.id,
          ctx.resumeId,
          coverNote ?? null,
          "Applied",
          m.score,
          1,
          toJson({
            matchedSkills: m.matchedSkills,
            missingSkills: m.missingSkills,
            reasons: m.reasons,
            eligibility: m.eligibility,
            breakdown: m.breakdown,
          }),
        ],
      );
      await q(
        "INSERT INTO application_status_history (application_id, old_status, new_status, changed_by, note) VALUES (?,?,?,?,?)",
        [r.insertId, null, "Applied", req.user.id, "Application submitted"],
      );
      const hr = await q("SELECT hr_user_id FROM companies WHERE id = ?", [job.companyId]);
      await notify(
        hr[0].hr_user_id,
        "New application",
        `${req.user.name} applied for ${job.title} (match ${m.score}%).`,
        "application",
        `/hr/jobs/${jobId}/applicants`,
        q,
      );
      await notify(
        req.user.id,
        "Application submitted",
        `Your application for ${job.title} at ${job.companyName} was received.`,
        "application",
        "/student/applications",
        q,
      );
      return r.insertId;
    });
    await audit(req, "application.create", "application", appId, `job=${jobId}`);
    ok(res, { applicationId: appId, matchScore: m.score }, 201);
  }),
);

const APP_SELECT = `
  SELECT a.*, j.title AS job_title, j.job_type, j.deadline, j.company_id, c.name AS company_name, c.hr_user_id
  FROM applications a JOIN jobs j ON j.id = a.job_id JOIN companies c ON c.id = j.company_id`;

router.get(
  "/mine",
  requireRole("student"),
  asyncH(async (req, res) => {
    const rows = await query(`${APP_SELECT} WHERE a.student_id = ? ORDER BY a.applied_at DESC`, [
      req.user.id,
    ]);
    const ids = rows.map((r) => r.id);
    const ints = ids.length
      ? await query(
          "SELECT * FROM interviews WHERE application_id IN (?) AND status <> 'cancelled' ORDER BY scheduled_at DESC",
          [ids],
        )
      : [];
    ok(res, {
      applications: rows.map((r) => ({
        id: r.id,
        jobId: r.job_id,
        jobTitle: r.job_title,
        jobType: r.job_type,
        companyName: r.company_name,
        status: r.status,
        matchScore: r.match_score,
        appliedAt: r.applied_at,
        updatedAt: r.updated_at,
        interview: ints.filter((i) => i.application_id === r.id).map(shapeInterview)[0] || null,
      })),
    });
  }),
);

const shapeInterview = (i) => ({
  id: i.id,
  applicationId: i.application_id,
  scheduledAt: i.scheduled_at,
  mode: i.mode,
  location: i.location,
  notes: i.notes,
  status: i.status,
  attended: i.attended === null ? null : !!i.attended,
});

// ---------- Interviews (declared before /:id) ----------
router.get(
  "/interviews/mine",
  requireRole("student", "hr"),
  asyncH(async (req, res) => {
    const base = `SELECT i.*, j.title AS job_title, c.name AS company_name, u.name AS student_name, a.student_id, a.job_id
    FROM interviews i JOIN applications a ON a.id = i.application_id JOIN jobs j ON j.id = a.job_id JOIN companies c ON c.id = j.company_id JOIN users u ON u.id = a.student_id`;
    const rows =
      req.user.role === "student"
        ? await query(`${base} WHERE a.student_id = ? ORDER BY i.scheduled_at DESC`, [req.user.id])
        : await query(`${base} WHERE c.hr_user_id = ? ORDER BY i.scheduled_at DESC`, [req.user.id]);
    ok(res, {
      interviews: rows.map((r) => ({
        ...shapeInterview(r),
        jobTitle: r.job_title,
        companyName: r.company_name,
        studentName: r.student_name,
        studentId: r.student_id,
        jobId: r.job_id,
      })),
    });
  }),
);

const interviewSchema = z.object({
  scheduledAt: dateTimeStr,
  mode: z.enum(["online", "in-person", "phone"]).default("online"),
  location: optStr(255),
  notes: optStr(500),
});
const toSqlDt = (s) => new Date(s).toISOString().slice(0, 19).replace("T", " ");

router.put(
  "/interviews/:iid",
  requireRole("hr"),
  idParam("iid"),
  validate(
    interviewSchema.extend({ status: z.enum(["scheduled", "completed", "cancelled"]).optional() }),
  ),
  asyncH(async (req, res) => {
    const iv = await one(
      `SELECT i.*, a.student_id, j.title, c.hr_user_id FROM interviews i JOIN applications a ON a.id = i.application_id JOIN jobs j ON j.id = a.job_id JOIN companies c ON c.id = j.company_id WHERE i.id = ?`,
      [req.params.iid],
    );
    if (!iv || iv.hr_user_id !== req.user.id) throw new HttpError(404, "Interview not found");
    const b = req.body;
    if (
      b.status !== "cancelled" &&
      b.status !== "completed" &&
      new Date(b.scheduledAt) < new Date()
    )
      throw new HttpError(400, "Interview time must be in the future");
    await query(
      "UPDATE interviews SET scheduled_at=?, mode=?, location=?, notes=?, status=COALESCE(?, status) WHERE id=?",
      [
        toSqlDt(b.scheduledAt),
        b.mode,
        b.location ?? null,
        b.notes ?? null,
        b.status ?? null,
        iv.id,
      ],
    );
    await notify(
      iv.student_id,
      b.status === "cancelled" ? "Interview cancelled" : "Interview updated",
      `${iv.title}: ${b.status === "cancelled" ? "your interview was cancelled" : `now ${new Date(b.scheduledAt).toUTCString()} (${b.mode})`}.`,
      "interview",
      "/student/applications",
    );
    await audit(req, "interview.update", "interview", iv.id);
    ok(res, {
      interview: shapeInterview(await one("SELECT * FROM interviews WHERE id = ?", [iv.id])),
    });
  }),
);

router.patch(
  "/interviews/:iid/attendance",
  requireRole("hr", "placement", "admin"),
  idParam("iid"),
  validate(z.object({ attended: z.boolean() })),
  asyncH(async (req, res) => {
    const iv = await one(
      "SELECT i.id, c.hr_user_id FROM interviews i JOIN applications a ON a.id=i.application_id JOIN jobs j ON j.id=a.job_id JOIN companies c ON c.id=j.company_id WHERE i.id=?",
      [req.params.iid],
    );
    if (!iv || (req.user.role === "hr" && iv.hr_user_id !== req.user.id))
      throw new HttpError(404, "Interview not found");
    await query(
      "UPDATE interviews SET attended=?, status=IF(status='scheduled','completed',status) WHERE id=?",
      [req.body.attended ? 1 : 0, iv.id],
    );
    await audit(req, "interview.attendance", "interview", iv.id, `attended=${req.body.attended}`);
    ok(res, {
      interview: shapeInterview(await one("SELECT * FROM interviews WHERE id = ?", [iv.id])),
    });
  }),
);

// ---------- Detail ----------
async function loadApp(req, id) {
  const a = await one(`${APP_SELECT} WHERE a.id = ?`, [id]);
  if (!a) throw new HttpError(404, "Application not found");
  const { role, id: uid } = req.user;
  const allowed =
    role === "admin" ||
    (role === "student" && a.student_id === uid) ||
    (role === "hr" && a.hr_user_id === uid);
  if (!allowed) throw new HttpError(404, "Application not found");
  return a;
}

router.get(
  "/:id",
  idParam(),
  asyncH(async (req, res) => {
    const a = await loadApp(req, req.params.id);
    const history = await query(
      "SELECT h.old_status, h.new_status, h.note, h.created_at, u.name AS changed_by FROM application_status_history h LEFT JOIN users u ON u.id = h.changed_by WHERE application_id = ? ORDER BY h.id",
      [a.id],
    );
    const interviews = (
      await query("SELECT * FROM interviews WHERE application_id = ? ORDER BY scheduled_at DESC", [
        a.id,
      ])
    ).map(shapeInterview);
    const m = parseJson(a.match_json, {});
    const out: any = {
      id: a.id,
      jobId: a.job_id,
      jobTitle: a.job_title,
      companyName: a.company_name,
      status: a.status,
      matchScore: a.match_score,
      appliedAt: a.applied_at,
      coverNote: a.cover_note,
      match: m,
      history,
      interviews,
      resumeId: a.resume_id,
    };
    if (req.user.role !== "student") {
      const s = await one(
        `SELECT u.id, u.name, u.email, u.phone, sp.* FROM users u LEFT JOIN student_profiles sp ON sp.user_id = u.id WHERE u.id = ?`,
        [a.student_id],
      );
      const ra = a.resume_id
        ? await one(
            "SELECT ats_score, extracted_json, corrected_json FROM resume_analyses WHERE resume_id = ?",
            [a.resume_id],
          )
        : null;
      out.student = {
        id: s.id,
        name: s.name,
        email: s.email,
        phone: s.phone,
        department: s.department,
        degree: s.degree,
        cgpa: s.cgpa,
        graduationYear: s.graduation_year,
        headline: s.headline,
        githubUrl: s.github_url,
        linkedinUrl: s.linkedin_url,
        skills: parseJson(s.skills_json, []),
        projects: parseJson(s.projects_json, []),
        certifications: parseJson(s.certifications_json, []),
        experience: parseJson(s.experience_json, []),
      };
      out.atsScore = ra?.ats_score ?? null;
    }
    ok(res, out);
  }),
);

// ---------- HR: status changes & interviews ----------
router.patch(
  "/:id/status",
  requireRole("hr"),
  requireApprovedCompany,
  idParam(),
  validate(z.object({ status: z.enum(STATUSES as [string, ...string[]]), note: optStr(500) })),
  asyncH(async (req, res) => {
    const a = await loadApp(req, req.params.id);
    const to = req.body.status;
    if (to === "Interview Scheduled")
      throw new HttpError(
        400,
        "Use the schedule-interview action to move an application to Interview Scheduled",
      );
    if (!TRANSITIONS[a.status].includes(to))
      throw new HttpError(400, `Cannot change status from "${a.status}" to "${to}"`);
    await withTx(async (q) => {
      await q("UPDATE applications SET status = ? WHERE id = ?", [to, a.id]);
      await q(
        "INSERT INTO application_status_history (application_id, old_status, new_status, changed_by, note) VALUES (?,?,?,?,?)",
        [a.id, a.status, to, req.user.id, req.body.note ?? null],
      );
      if (to === "Selected") {
        await q(
          "INSERT INTO placement_results (student_id, company_id, job_id, drive_id, result, recorded_by) SELECT ?, ?, ?, j.drive_id, 'selected', ? FROM jobs j WHERE j.id = ? ON DUPLICATE KEY UPDATE job_id = VALUES(job_id)",
          [a.student_id, a.company_id, a.job_id, req.user.id, a.job_id],
        );
      }
      const msg =
        {
          "Under Review": "is now under review",
          Shortlisted: "has been shortlisted",
          Selected: "has been SELECTED — congratulations!",
          Rejected: "was not taken forward",
        }[to] || `moved to ${to}`;
      await notify(
        a.student_id,
        `Application ${to}`,
        `Your application for ${a.job_title} at ${a.company_name} ${msg}.${req.body.note ? " Note: " + req.body.note : ""}`,
        "status",
        "/student/applications",
        q,
      );
    });
    await audit(req, "application.status", "application", a.id, `${a.status} -> ${to}`);
    ok(res, { id: a.id, status: to });
  }),
);

router.post(
  "/:id/interview",
  requireRole("hr"),
  requireApprovedCompany,
  idParam(),
  validate(interviewSchema),
  asyncH(async (req, res) => {
    const a = await loadApp(req, req.params.id);
    if (!["Shortlisted", "Interview Scheduled"].includes(a.status))
      throw new HttpError(400, "Only shortlisted candidates can be scheduled for interview");
    const b = req.body;
    if (new Date(b.scheduledAt) < new Date())
      throw new HttpError(400, "Interview time must be in the future");
    const id = await withTx(async (q) => {
      const r = await q(
        "INSERT INTO interviews (application_id, scheduled_at, mode, location, notes, created_by) VALUES (?,?,?,?,?,?)",
        [a.id, toSqlDt(b.scheduledAt), b.mode, b.location ?? null, b.notes ?? null, req.user.id],
      );
      if (a.status !== "Interview Scheduled") {
        await q("UPDATE applications SET status = 'Interview Scheduled' WHERE id = ?", [a.id]);
        await q(
          "INSERT INTO application_status_history (application_id, old_status, new_status, changed_by, note) VALUES (?,?,?,?,?)",
          [a.id, a.status, "Interview Scheduled", req.user.id, `Interview on ${b.scheduledAt}`],
        );
      }
      await notify(
        a.student_id,
        "Interview scheduled",
        `${a.job_title} at ${a.company_name}: ${new Date(b.scheduledAt).toUTCString()} (${b.mode}${b.location ? ", " + b.location : ""}).`,
        "interview",
        "/student/applications",
        q,
      );
      return r.insertId;
    });
    await audit(req, "interview.create", "interview", id, `application=${a.id}`);
    ok(
      res,
      { interview: shapeInterview(await one("SELECT * FROM interviews WHERE id = ?", [id])) },
      201,
    );
  }),
);

// ---------- Student: withdraw (delete) an application ----------
router.delete(
  "/:id",
  requireRole("student"),
  idParam(),
  asyncH(async (req, res) => {
    const a = await one("SELECT id, student_id, status FROM applications WHERE id = ?", [req.params.id]);
    if (!a) throw new HttpError(404, "Application not found");
    if (a.student_id !== req.user.id) throw new HttpError(403, "Not your application");
    await withTx(async (q) => {
      await q("DELETE FROM application_status_history WHERE application_id = ?", [a.id]);
      await q("DELETE FROM interviews WHERE application_id = ?", [a.id]);
      await q("DELETE FROM applications WHERE id = ?", [a.id]);
    });
    await audit(req, "application.withdraw", "application", a.id, `status=${a.status}`);
    ok(res, { message: "Application withdrawn" });
  }),
);

export default router;
