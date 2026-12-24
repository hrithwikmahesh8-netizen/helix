import { Router } from "express";
import {
  z,
  validate,
  idParam,
  optStr,
  optNum,
  optInt,
  strList,
  dateStr,
} from "../middleware/validate.js";
import { authenticate, requireRole, requireApprovedCompany } from "../middleware/auth.js";
import { query, one, withTx } from "../db/pool.js";
import {
  asyncH,
  ok,
  HttpError,
  toJson,
  parseJson,
  pageParams,
  todayStr,
  escapeLike,
} from "../utils/helpers.js";
import { canonicalList } from "../services/skills.js";
import { loadStudentContext } from "../services/studentContext.js";
import {
  JOB_SELECT,
  shapeJob,
  skillsForJobs,
  getJob,
  saveJobSkills,
  corpusTexts,
  matchForJob,
} from "../services/jobService.js";
import { audit } from "../services/audit.js";
import { notifyMany } from "../services/notify.js";

const router = Router();
router.use(authenticate);

const jobSchema = z
  .object({
    title: z.string().trim().min(3).max(200),
    description: z.string().trim().min(20, "Description must be at least 20 characters").max(8000),
    jobType: z.enum(["job", "internship"]).default("job"),
    location: optStr(120),
    salaryMin: optInt(0, 100000000),
    salaryMax: optInt(0, 100000000),
    minCgpa: optNum(0, 10),
    eligibleDegrees: strList(15, 40).default([]),
    eligibleYears: z.array(z.coerce.number().int().min(2000).max(2100)).max(10).default([]),
    applicationRequirements: optStr(500),
    deadline: dateStr,
    requiredSkills: strList(40).default([]),
  })
  .refine(
    (j) => j.salaryMin === undefined || j.salaryMax === undefined || j.salaryMax >= j.salaryMin,
    { message: "salaryMax must be ≥ salaryMin", path: ["salaryMax"] },
  );

// ---------- list / search (all roles) ----------
router.get(
  "/",
  asyncH(async (req, res) => {
    const {
      q,
      type,
      location,
      skill,
      sort = "recent",
      eligibleOnly,
      minMatch,
      status,
    } = req.query as any;
    const where: string[] = [];
    const params: any[] = [];
    const role = req.user.role;
    if (role === "student" || role === "placement" || role === "hr") {
      where.push("j.status = 'open'");
      where.push("j.deadline >= CURDATE()");
    } else if (status === "open" || status === "closed") {
      where.push("j.status = ?");
      params.push(status);
    }
    if (q) {
      where.push("(j.title LIKE ? OR j.description LIKE ? OR c.name LIKE ?)");
      const l = `%${escapeLike(String(q).slice(0, 100))}%`;
      params.push(l, l, l);
    }
    if (type === "job" || type === "internship") {
      where.push("j.job_type = ?");
      params.push(type);
    }
    if (location) {
      where.push("j.location LIKE ?");
      params.push(`%${escapeLike(String(location).slice(0, 100))}%`);
    }
    if (skill) {
      where.push(
        "EXISTS (SELECT 1 FROM job_required_skills s WHERE s.job_id = j.id AND s.skill = ?)",
      );
      params.push(String(skill));
    }
    const rows = await query(
      `${JOB_SELECT} ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY j.created_at DESC LIMIT 300`,
      params,
    );
    const skillMap = await skillsForJobs(rows.map((r) => r.id));
    let items = rows.map((r) => shapeJob(r, skillMap.get(r.id) || []));

    let applied = new Set();
    if (role === "student") {
      const ctx = await loadStudentContext(req.user.id);
      const corpus = await corpusTexts();
      const a = await query("SELECT job_id FROM applications WHERE student_id = ?", [req.user.id]);
      applied = new Set(a.map((x) => x.job_id));
      items = items.map((j) => ({
        ...j,
        applied: applied.has(j.id),
        match: matchForJob(ctx.student, j, corpus),
      }));
      if (eligibleOnly === "true") items = items.filter((j) => j.match.eligible);
      if (minMatch) items = items.filter((j) => j.match.score >= Number(minMatch));
    }
    const cmp =
      {
        match: (a, b) => (b.match?.score ?? 0) - (a.match?.score ?? 0),
        deadline: (a, b) => a.deadline.localeCompare(b.deadline),
        salary: (a, b) => (b.salaryMax || 0) - (a.salaryMax || 0),
        recent: (a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || b.id - a.id,
      }[sort] || null;
    if (cmp) items.sort(cmp);
    const { page, limit, offset } = pageParams(req.query, 12);
    ok(res, { total: items.length, page, limit, jobs: items.slice(offset, offset + limit) });
  }),
);

// ---------- Student: saved jobs ----------
router.get(
  "/saved",
  requireRole("student"),
  asyncH(async (req, res) => {
    const rows = await query("SELECT job_id FROM saved_jobs WHERE student_id = ?", [req.user.id]);
    ok(res, { jobIds: rows.map((r) => r.job_id) });
  }),
);

router.post(
  "/:id/save",
  requireRole("student"),
  idParam(),
  asyncH(async (req, res) => {
    const job = await getJob(req.params.id);
    if (!job) throw new HttpError(404, "Job not found");
    await query("INSERT IGNORE INTO saved_jobs (student_id, job_id) VALUES (?,?)", [
      req.user.id,
      req.params.id,
    ]);
    await audit(req, "job.save", "job", req.params.id);
    ok(res, { message: "Saved" }, 201);
  }),
);

router.delete(
  "/:id/save",
  requireRole("student"),
  idParam(),
  asyncH(async (req, res) => {
    await query("DELETE FROM saved_jobs WHERE student_id = ? AND job_id = ?", [
      req.user.id,
      req.params.id,
    ]);
    await audit(req, "job.unsave", "job", req.params.id);
    ok(res, { message: "Removed" });
  }),
);

// ---------- HR: my jobs ----------
router.get(
  "/mine",
  requireRole("hr"),
  asyncH(async (req, res) => {
    const rows = await query(`${JOB_SELECT} WHERE c.hr_user_id = ? ORDER BY j.created_at DESC`, [
      req.user.id,
    ]);
    const counts = await query(
      `SELECT a.job_id, COUNT(*) AS n, SUM(a.status='Shortlisted') AS shortlisted, SUM(a.status='Selected') AS selected
     FROM applications a JOIN jobs j ON j.id = a.job_id JOIN companies c ON c.id = j.company_id WHERE c.hr_user_id = ? GROUP BY a.job_id`,
      [req.user.id],
    );
    const cm = new Map<any, any>(counts.map((c: any) => [c.job_id, c]));
    const skillMap = await skillsForJobs(rows.map((r) => r.id));
    ok(res, {
      jobs: rows.map((r) => ({
        ...shapeJob(r, skillMap.get(r.id) || []),
        applicants: cm.get(r.id)?.n || 0,
        shortlisted: Number(cm.get(r.id)?.shortlisted || 0),
        selected: Number(cm.get(r.id)?.selected || 0),
      })),
    });
  }),
);

router.get(
  "/:id",
  idParam(),
  asyncH(async (req, res) => {
    const job = await getJob(req.params.id);
    if (!job) throw new HttpError(404, "Job not found");
    const role = req.user.role;
    if (role === "hr") {
      const c = await one("SELECT id FROM companies WHERE hr_user_id = ?", [req.user.id]);
      if (c?.id !== job.companyId && job.status !== "open")
        throw new HttpError(404, "Job not found");
    } else if (role === "student" && job.status !== "open") {
      const had = await one("SELECT id FROM applications WHERE job_id = ? AND student_id = ?", [
        job.id,
        req.user.id,
      ]);
      if (!had) throw new HttpError(404, "Job not found");
    }
    const out: any = { job };
    if (role === "student") {
      const ctx = await loadStudentContext(req.user.id);
      out.match = matchForJob(ctx.student, job, await corpusTexts());
      out.applied = !!(await one(
        "SELECT id FROM applications WHERE job_id = ? AND student_id = ?",
        [job.id, req.user.id],
      ));
      out.hasResume = !!ctx.resumeId;
    }
    ok(res, out);
  }),
);

// ---------- HR: create / update / close / delete ----------
async function ownJob(req) {
  const job = await getJob(req.params.id);
  if (!job) throw new HttpError(404, "Job not found");
  const c = await one("SELECT id FROM companies WHERE hr_user_id = ?", [req.user.id]);
  if (!c || c.id !== job.companyId) throw new HttpError(403, "This job belongs to another company");
  return job;
}

router.post(
  "/",
  requireRole("hr"),
  requireApprovedCompany,
  validate(jobSchema),
  asyncH(async (req, res) => {
    const b = req.body;
    if (b.deadline < todayStr()) throw new HttpError(400, "Deadline cannot be in the past");
    const id = await withTx(async (q) => {
      const r = await q(
        `INSERT INTO jobs (company_id, posted_by, title, description, job_type, location, salary_min, salary_max, min_cgpa, eligible_degrees, eligible_years, application_requirements, deadline)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          req.company.id,
          req.user.id,
          b.title,
          b.description,
          b.jobType,
          b.location ?? null,
          b.salaryMin ?? null,
          b.salaryMax ?? null,
          b.minCgpa ?? null,
          toJson(b.eligibleDegrees),
          toJson(b.eligibleYears),
          b.applicationRequirements ?? null,
          b.deadline,
        ],
      );
      await saveJobSkills(q, r.insertId, b.title, b.description, canonicalList(b.requiredSkills));
      const studs = await q("SELECT id FROM users WHERE role='student' AND status='active'");
      await notifyMany(
        studs.map((s) => s.id),
        "New vacancy",
        `${b.title} at ${req.company?.name ?? "A company"}`,
        "match",
        "/student/jobs",
        q,
      );
      return r.insertId;
    });
    await audit(req, "job.create", "job", id, b.title);
    ok(res, { job: await getJob(id) }, 201);
  }),
);

router.put(
  "/:id",
  requireRole("hr"),
  idParam(),
  validate(jobSchema),
  asyncH(async (req, res) => {
    const cur = await ownJob(req);
    const b = req.body;
    await withTx(async (q) => {
      await q(
        `UPDATE jobs SET title=?, description=?, job_type=?, location=?, salary_min=?, salary_max=?, min_cgpa=?, eligible_degrees=?, eligible_years=?, application_requirements=?, deadline=? WHERE id=?`,
        [
          b.title,
          b.description,
          b.jobType,
          b.location ?? null,
          b.salaryMin ?? null,
          b.salaryMax ?? null,
          b.minCgpa ?? null,
          toJson(b.eligibleDegrees),
          toJson(b.eligibleYears),
          b.applicationRequirements ?? null,
          b.deadline,
          cur.id,
        ],
      );
      await saveJobSkills(q, cur.id, b.title, b.description, canonicalList(b.requiredSkills));
    });
    await audit(req, "job.update", "job", cur.id);
    ok(res, { job: await getJob(cur.id) });
  }),
);

router.post(
  "/:id/close",
  requireRole("hr"),
  idParam(),
  asyncH(async (req, res) => {
    const j = await ownJob(req);
    await query("UPDATE jobs SET status='closed' WHERE id=?", [j.id]);
    await audit(req, "job.close", "job", j.id);
    ok(res, { job: await getJob(j.id) });
  }),
);
router.post(
  "/:id/reopen",
  requireRole("hr"),
  idParam(),
  asyncH(async (req, res) => {
    const j = await ownJob(req);
    if (j.deadline < todayStr())
      throw new HttpError(400, "Extend the deadline (edit the job) before reopening");
    await query("UPDATE jobs SET status='open' WHERE id=?", [j.id]);
    ok(res, { job: await getJob(j.id) });
  }),
);

router.delete(
  "/:id",
  requireRole("hr", "admin"),
  idParam(),
  asyncH(async (req, res) => {
    let job;
    if (req.user.role === "hr") job = await ownJob(req);
    else {
      job = await getJob(req.params.id);
      if (!job) throw new HttpError(404, "Job not found");
    }
    const n = await one("SELECT COUNT(*) AS n FROM applications WHERE job_id = ?", [job.id]);
    if (n.n > 0 && req.user.role !== "admin")
      throw new HttpError(
        409,
        "This job already has applications and cannot be deleted. Close it instead.",
      );
    await query("DELETE FROM jobs WHERE id = ?", [job.id]);
    await audit(req, "job.delete", "job", job.id, job.title);
    ok(res, { message: "Job deleted" });
  }),
);

// ---------- HR: ranked applicants ----------
router.get(
  "/:id/applicants",
  requireRole("hr", "admin"),
  idParam(),
  asyncH(async (req, res) => {
    let job;
    if (req.user.role === "hr") job = await ownJob(req);
    else {
      job = await getJob(req.params.id);
      if (!job) throw new HttpError(404, "Job not found");
    }
    const sortQuery = req.query.sort as any;
    const sort = ["match", "eligibility", "date"].includes(sortQuery) ? sortQuery : "match";
    const order = {
      match: "a.match_score DESC, a.applied_at ASC",
      eligibility: "a.eligible DESC, a.match_score DESC",
      date: "a.applied_at DESC",
    }[sort];
    const status = req.query.status as any;
    const rows = await query(
      `SELECT a.*, u.name, u.email, u.phone, sp.department, sp.degree, sp.cgpa, sp.graduation_year, sp.skills_json, ra.ats_score, ra.status AS resume_status
     FROM applications a JOIN users u ON u.id = a.student_id LEFT JOIN student_profiles sp ON sp.user_id = a.student_id
     LEFT JOIN resume_analyses ra ON ra.resume_id = a.resume_id
     WHERE a.job_id = ? ${status ? "AND a.status = ?" : ""} ORDER BY ${order}`,
      status ? [job.id, status] : [job.id],
    );
    ok(res, {
      job: {
        id: job.id,
        title: job.title,
        requiredSkills: job.requiredSkills,
        minCgpa: job.minCgpa,
        deadline: job.deadline,
        status: job.status,
      },
      sort,
      applicants: rows.map((r, i) => {
        const m = parseJson(r.match_json, {});
        return {
          rank: i + 1,
          applicationId: r.id,
          studentId: r.student_id,
          name: r.name,
          email: r.email,
          phone: r.phone,
          department: r.department,
          degree: r.degree,
          cgpa: r.cgpa,
          graduationYear: r.graduation_year,
          status: r.status,
          matchScore: r.match_score,
          eligible: !!r.eligible,
          eligibility: m.eligibility || [],
          matchedSkills: m.matchedSkills || [],
          missingSkills: m.missingSkills || [],
          reasons: m.reasons || [],
          atsScore: r.ats_score,
          skills: parseJson(r.skills_json, []),
          resumeId: r.resume_id,
          appliedAt: r.applied_at,
          coverNote: r.cover_note,
        };
      }),
    });
  }),
);

export default router;
