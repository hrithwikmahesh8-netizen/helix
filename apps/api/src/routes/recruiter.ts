import { Router } from "express";
import { z, validate, optStr } from "../middleware/validate.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { query, one } from "../db/pool.js";
import { asyncH, ok } from "../utils/helpers.js";
import { audit } from "../services/audit.js";

const router = Router();
router.use(authenticate, requireRole("hr"));

const shape = (c) => ({
  id: c.id,
  name: c.name,
  industry: c.industry,
  website: c.website,
  location: c.location,
  contactEmail: c.contact_email,
  description: c.description,
  verificationStatus: c.verification_status,
  verificationNote: c.verification_note,
});

router.get(
  "/company",
  asyncH(async (req, res) =>
    ok(res, {
      company: shape(await one("SELECT * FROM companies WHERE hr_user_id = ?", [req.user.id])),
    }),
  ),
);

router.put(
  "/company",
  validate(
    z.object({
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
  ),
  asyncH(async (req, res) => {
    const b = req.body;
    await query(
      "UPDATE companies SET name=?, industry=?, website=?, location=?, contact_email=?, description=? WHERE hr_user_id=?",
      [
        b.name,
        b.industry ?? null,
        b.website ?? null,
        b.location ?? null,
        b.contactEmail ?? null,
        b.description ?? null,
        req.user.id,
      ],
    );
    await audit(req, "company.update", "company", null);
    ok(res, {
      company: shape(await one("SELECT * FROM companies WHERE hr_user_id = ?", [req.user.id])),
    });
  }),
);

router.get(
  "/stats",
  asyncH(async (req, res) => {
    const c = await one("SELECT id, verification_status FROM companies WHERE hr_user_id = ?", [
      req.user.id,
    ]);
    const jobs = await one(
      "SELECT COUNT(*) AS total, SUM(status='open') AS open_jobs, SUM(status='closed') AS closed_jobs FROM jobs WHERE company_id = ?",
      [c.id],
    );
    const byStatus = await query(
      "SELECT a.status, COUNT(*) AS n FROM applications a JOIN jobs j ON j.id=a.job_id WHERE j.company_id = ? GROUP BY a.status",
      [c.id],
    );
    const perJob = await query(
      `SELECT j.id, j.title, COUNT(a.id) AS applicants, ROUND(AVG(a.match_score),1) AS avg_match FROM jobs j LEFT JOIN applications a ON a.job_id=j.id
     WHERE j.company_id = ? GROUP BY j.id, j.title ORDER BY applicants DESC LIMIT 8`,
      [c.id],
    );
    const perDay = await query(
      `SELECT DATE(a.applied_at) AS day, COUNT(*) AS n FROM applications a JOIN jobs j ON j.id=a.job_id
     WHERE j.company_id = ? AND a.applied_at >= DATE_SUB(CURDATE(), INTERVAL 30 DAY) GROUP BY DATE(a.applied_at) ORDER BY day`,
      [c.id],
    );
    const upcoming = await one(
      `SELECT COUNT(*) AS n FROM interviews i JOIN applications a ON a.id=i.application_id JOIN jobs j ON j.id=a.job_id
     WHERE j.company_id = ? AND i.status='scheduled' AND i.scheduled_at >= NOW()`,
      [c.id],
    );
    const m = Object.fromEntries(byStatus.map((r) => [r.status, r.n]));
    ok(res, {
      verificationStatus: c.verification_status,
      jobs: {
        total: jobs.total,
        open: Number(jobs.open_jobs || 0),
        closed: Number(jobs.closed_jobs || 0),
      },
      applicationsByStatus: m,
      totalApplications: byStatus.reduce((s, r) => s + r.n, 0),
      upcomingInterviews: upcoming.n,
      perJob,
      applicationsPerDay: perDay,
    });
  }),
);

export default router;
