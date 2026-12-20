import { Router } from "express";
import { z, validate, optStr, optNum, optInt, strList } from "../middleware/validate.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { one, query, withTx } from "../db/pool.js";
import { asyncH, ok, parseJson, toJson } from "../utils/helpers.js";
import { canonicalList } from "../services/skills.js";
import { loadStudentContext } from "../services/studentContext.js";
import {
  JOB_SELECT,
  shapeJob,
  skillsForJobs,
  corpusTexts,
  matchForJob,
} from "../services/jobService.js";
import { audit } from "../services/audit.js";

const router = Router();
router.use(authenticate, requireRole("student"));

const item = (extra = {}) =>
  z
    .object({
      title: z.string().trim().max(160).optional(),
      description: z.string().trim().max(1000).optional(),
      ...extra,
    })
    .passthrough();
const profileSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  phone: optStr(30),
  rollNo: optStr(40),
  department: optStr(80),
  degree: optStr(40),
  cgpa: optNum(0, 10),
  graduationYear: optInt(2000, 2100),
  headline: optStr(200),
  location: optStr(120),
  linkedinUrl: optStr(255),
  githubUrl: optStr(255),
  skills: strList(80).optional(),
  education: z
    .array(
      z.object({
        institution: z.string().trim().max(160).optional(),
        degree: z.string().trim().max(100).optional(),
        year: z.string().trim().max(20).optional(),
        score: z.string().trim().max(30).optional(),
      }),
    )
    .max(10)
    .optional(),
  projects: z
    .array(item({ link: z.string().max(255).optional() }))
    .max(15)
    .optional(),
  certifications: z
    .array(
      z.object({
        name: z.string().trim().max(160),
        issuer: z.string().trim().max(120).optional(),
        year: z.string().trim().max(10).optional(),
      }),
    )
    .max(20)
    .optional(),
  experience: z
    .array(
      z.object({
        company: z.string().trim().max(160).optional(),
        role: z.string().trim().max(120).optional(),
        duration: z.string().trim().max(60).optional(),
        description: z.string().trim().max(1000).optional(),
      }),
    )
    .max(10)
    .optional(),
});

function shapeProfile(u, p) {
  return {
    name: u.name,
    email: u.email,
    phone: u.phone,
    rollNo: p.roll_no,
    department: p.department,
    degree: p.degree,
    cgpa: p.cgpa,
    graduationYear: p.graduation_year,
    headline: p.headline,
    location: p.location,
    linkedinUrl: p.linkedin_url,
    githubUrl: p.github_url,
    skills: parseJson(p.skills_json, []),
    education: parseJson(p.education_json, []),
    projects: parseJson(p.projects_json, []),
    certifications: parseJson(p.certifications_json, []),
    experience: parseJson(p.experience_json, []),
  };
}
function completeness(sp) {
  const checks = [
    sp.department,
    sp.degree,
    sp.cgpa != null,
    sp.graduationYear,
    sp.headline,
    sp.skills.length >= 3,
    sp.projects.length,
    sp.education.length,
    sp.phone,
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

router.get(
  "/me",
  asyncH(async (req, res) => {
    const u = await one("SELECT name, email, phone FROM users WHERE id = ?", [req.user.id]);
    const p = await one("SELECT * FROM student_profiles WHERE user_id = ?", [req.user.id]);
    const sp = shapeProfile(u, p);
    ok(res, { profile: sp, completeness: completeness(sp) });
  }),
);

router.put(
  "/me",
  validate(profileSchema),
  asyncH(async (req, res) => {
    const b = req.body;
    const cur = await one("SELECT * FROM student_profiles WHERE user_id = ?", [req.user.id]);
    const pick = (k, col, dflt) => (b[k] !== undefined ? b[k] : dflt);
    await withTx(async (q) => {
      if (b.name !== undefined || b.phone !== undefined) {
        await q(
          "UPDATE users SET name = COALESCE(?, name), phone = COALESCE(?, phone) WHERE id = ?",
          [b.name ?? null, b.phone ?? null, req.user.id],
        );
      }
      await q(
        `UPDATE student_profiles SET roll_no=?, department=?, degree=?, cgpa=?, graduation_year=?, headline=?, location=?, linkedin_url=?, github_url=?,
      skills_json=?, education_json=?, projects_json=?, certifications_json=?, experience_json=? WHERE user_id=?`,
        [
          pick("rollNo", "", cur.roll_no),
          pick("department", "", cur.department),
          pick("degree", "", cur.degree),
          pick("cgpa", "", cur.cgpa),
          pick("graduationYear", "", cur.graduation_year),
          pick("headline", "", cur.headline),
          pick("location", "", cur.location),
          pick("linkedinUrl", "", cur.linkedin_url),
          pick("githubUrl", "", cur.github_url),
          b.skills !== undefined ? toJson(canonicalList(b.skills)) : cur.skills_json,
          b.education !== undefined ? toJson(b.education) : cur.education_json,
          b.projects !== undefined ? toJson(b.projects) : cur.projects_json,
          b.certifications !== undefined ? toJson(b.certifications) : cur.certifications_json,
          b.experience !== undefined ? toJson(b.experience) : cur.experience_json,
          req.user.id,
        ],
      );
    });
    await audit(req, "student.profile_update", "user", req.user.id);
    const u = await one("SELECT name, email, phone FROM users WHERE id = ?", [req.user.id]);
    const p = await one("SELECT * FROM student_profiles WHERE user_id = ?", [req.user.id]);
    const sp = shapeProfile(u, p);
    ok(res, { profile: sp, completeness: completeness(sp) });
  }),
);

router.get(
  "/me/dashboard",
  asyncH(async (req, res) => {
    const id = req.user.id;
    const byStatus = await query(
      "SELECT status, COUNT(*) AS n FROM applications WHERE student_id = ? GROUP BY status",
      [id],
    );
    const ctx = await loadStudentContext(id);
    const jobs = await query(
      `${JOB_SELECT} WHERE j.status='open' AND j.deadline >= CURDATE() ORDER BY j.created_at DESC LIMIT 200`,
    );
    const skills = await skillsForJobs(jobs.map((j) => j.id));
    const corpus = await corpusTexts();
    const ranked = jobs
      .map((j) => {
        const job = shapeJob(j, skills.get(j.id) || []);
        const m = matchForJob(ctx.student, job, corpus);
        return { job, match: m };
      })
      .sort((a, b) => b.match.score - a.match.score);
    const interviews = await query(
      `SELECT i.id, i.scheduled_at, i.mode, i.location, j.title, c.name AS company_name FROM interviews i
     JOIN applications a ON a.id = i.application_id JOIN jobs j ON j.id = a.job_id JOIN companies c ON c.id = j.company_id
     WHERE a.student_id = ? AND i.status = 'scheduled' AND i.scheduled_at >= NOW() ORDER BY i.scheduled_at LIMIT 5`,
      [id],
    );
    const events = await query(
      "SELECT id, title, drive_date AS date, 'drive' AS kind FROM placement_drives WHERE status='upcoming' AND drive_date >= NOW() ORDER BY drive_date LIMIT 3",
    );
    const fairs = await query(
      "SELECT id, title, fair_date AS date, 'fair' AS kind FROM job_fairs WHERE status='upcoming' AND fair_date >= NOW() ORDER BY fair_date LIMIT 3",
    );
    const u = await one("SELECT name, email, phone FROM users WHERE id = ?", [id]);
    const sp = shapeProfile(u, ctx.profile);
    ok(res, {
      applicationsByStatus: Object.fromEntries(byStatus.map((r) => [r.status, r.n])),
      totalApplications: byStatus.reduce((s, r) => s + r.n, 0),
      atsScore: ctx.analysis?.atsScore ?? null,
      hasResume: !!ctx.analysis,
      profileCompleteness: completeness(sp),
      topMatches: ranked.slice(0, 5).map((r) => ({
        id: r.job.id,
        title: r.job.title,
        companyName: r.job.companyName,
        score: r.match.score,
        eligible: r.match.eligible,
      })),
      openJobs: jobs.length,
      upcomingInterviews: interviews,
      upcomingEvents: [...events, ...fairs]
        .sort((a, b) => String(a.date).localeCompare(String(b.date)))
        .slice(0, 4),
    });
  }),
);

export default router;
