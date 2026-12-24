import { Router } from "express";
import { z, validate, idParam, optStr, optInt } from "../middleware/validate.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { query, one, withTx } from "../db/pool.js";
import { asyncH, ok, HttpError, toJson, parseJson } from "../utils/helpers.js";
import { audit } from "../services/audit.js";
import { notifyMany } from "../services/notify.js";

const router = Router();
router.use(authenticate);

const questionSchema = z.object({
  id: z.string().trim().min(1).max(40),
  category: z.string().trim().min(1).max(40),
  text: z.string().trim().min(3).max(1000),
  options: z.array(z.string().trim().min(1).max(200)).min(2).max(8),
  answer: z.string().trim().min(1).max(200),
  explanation: z.string().trim().max(500).optional(),
});

const testSchema = z.object({
  title: z.string().trim().min(3).max(200),
  jobId: z.coerce.number().int().positive().optional(),
  durationMin: z.coerce.number().int().min(5).max(180).default(15),
  questions: z.array(questionSchema).min(1).max(60),
  open: z.boolean().optional(),
});

function shapeTest(r: any, role?: string) {
  const questions = parseJson(r.questions_json, []) as any[];
  const safeQuestions =
    role === "student"
      ? questions.map(({ answer, explanation, ...rest }) => rest)
      : questions;
  return {
    id: r.id,
    title: r.title,
    companyId: r.company_id,
    jobId: r.job_id,
    durationMin: r.duration_min,
    questions: safeQuestions,
    open: !!r.is_open,
    createdBy: r.created_by,
    createdAt: r.created_at,
  };
}

// ---------- list ----------
router.get(
  "/",
  asyncH(async (req, res) => {
    const role = req.user.role;
    let rows;
    if (role === "hr") {
      const c = await one("SELECT id FROM companies WHERE hr_user_id = ?", [req.user.id]);
      rows = c
        ? await query("SELECT * FROM aptitude_tests WHERE company_id = ? ORDER BY created_at DESC", [c.id])
        : await query("SELECT * FROM aptitude_tests WHERE created_by = ? ORDER BY created_at DESC", [req.user.id]);
    } else if (role === "student") {
      rows = await query("SELECT * FROM aptitude_tests WHERE is_open = 1 ORDER BY created_at DESC");
    } else {
      rows = await query("SELECT * FROM aptitude_tests ORDER BY created_at DESC");
    }
    ok(res, { tests: rows.map((r) => shapeTest(r, req.user.role)) });
  }),
);

// ---------- create (HR) ----------
router.post(
  "/",
  requireRole("hr"),
  validate(testSchema),
  asyncH(async (req, res) => {
    const b = req.body;
    const c = await one("SELECT id, name, verification_status FROM companies WHERE hr_user_id = ?", [req.user.id]);
    if (!c || c.verification_status !== "approved")
      throw new HttpError(403, "Your company must be approved before creating tests");
    if (b.jobId) {
      const j = await one("SELECT id FROM jobs WHERE id = ? AND company_id = ?", [b.jobId, c.id]);
      if (!j) throw new HttpError(400, "Unknown vacancy");
    }
    const id = await withTx(async (q) => {
      const r = await q(
        "INSERT INTO aptitude_tests (title, company_id, job_id, duration_min, questions_json, is_open, created_by) VALUES (?,?,?,?,?,?,?)",
        [
          b.title,
          c.id,
          b.jobId ?? null,
          b.durationMin,
          toJson(b.questions),
          b.open === false ? 0 : 1,
          req.user.id,
        ],
      );
      return r.insertId;
    });
    await audit(req, "aptitude.create", "aptitude_test", id, b.title);
    const studs = await query("SELECT id FROM users WHERE role='student' AND status='active'");
    await notifyMany(
      studs.map((s) => s.id),
      "New aptitude test",
      `${c.name}: ${b.title}`,
      "aptitude",
      "/student/tests",
    );
    const row = await one("SELECT * FROM aptitude_tests WHERE id = ?", [id]);
    ok(res, { test: shapeTest(row, req.user.role) }, 201);
  }),
);

// ---------- get one ----------
router.get(
  "/:id",
  idParam(),
  asyncH(async (req, res) => {
    const row = await one("SELECT * FROM aptitude_tests WHERE id = ?", [req.params.id]);
    if (!row) throw new HttpError(404, "Test not found");
    if (!row.is_open && req.user.role === "student")
      throw new HttpError(404, "Test not found");
    ok(res, { test: shapeTest(row, req.user.role) });
  }),
);

// ---------- toggle open (HR) ----------
router.patch(
  "/:id",
  requireRole("hr", "admin"),
  idParam(),
  validate(z.object({ open: z.boolean().optional(), title: z.string().trim().min(3).max(200).optional() })),
  asyncH(async (req, res) => {
    const row = await one("SELECT * FROM aptitude_tests WHERE id = ?", [req.params.id]);
    if (!row) throw new HttpError(404, "Test not found");
    if (req.user.role === "hr") {
      const c = await one("SELECT id FROM companies WHERE hr_user_id = ?", [req.user.id]);
      if (!c || c.id !== row.company_id) throw new HttpError(403, "Forbidden");
    }
    const sets: string[] = [];
    const params: any[] = [];
    if (req.body.open !== undefined) {
      sets.push("is_open = ?");
      params.push(req.body.open ? 1 : 0);
    }
    if (req.body.title) {
      sets.push("title = ?");
      params.push(req.body.title);
    }
    if (sets.length) {
      params.push(req.params.id);
      await query(`UPDATE aptitude_tests SET ${sets.join(", ")} WHERE id = ?`, params);
    }
    const updated = await one("SELECT * FROM aptitude_tests WHERE id = ?", [req.params.id]);
    ok(res, { test: shapeTest(updated, req.user.role) });
  }),
);

// ---------- submit attempt (student) ----------
router.post(
  "/:id/attempts",
  requireRole("student"),
  idParam(),
  validate(
    z.object({
      answers: z.record(z.string(), z.string()).default({}),
      secondsUsed: z.coerce.number().int().min(0).max(100000).default(0),
    }),
  ),
  asyncH(async (req, res) => {
    const row = await one("SELECT * FROM aptitude_tests WHERE id = ? AND is_open = 1", [req.params.id]);
    if (!row) throw new HttpError(404, "Test not found");
    const dup = await one("SELECT id FROM aptitude_attempts WHERE test_id = ? AND student_id = ?", [row.id, req.user.id]);
    if (dup) throw new HttpError(409, "You have already attempted this test");
    const questions = parseJson(row.questions_json, []) as any[];
    const answers = req.body.answers || {};
    const correct = questions.filter((q) => answers[q.id] === q.answer).length;
    const total = questions.length;
    const percent = total ? Math.round((correct / total) * 100) : 0;
    let id: number;
    try {
      id = (
        await query(
          "INSERT INTO aptitude_attempts (test_id, student_id, answers_json, correct, total, percent, seconds_used) VALUES (?,?,?,?,?,?,?)",
          [row.id, req.user.id, toJson(answers), correct, total, percent, req.body.secondsUsed],
        )
      ).insertId;
    } catch (e: any) {
      if (e?.code === "ER_DUP_ENTRY") throw new HttpError(409, "You have already attempted this test");
      throw e;
    }
    await audit(req, "aptitude.attempt", "aptitude_test", row.id, `score=${percent}`);
    ok(res, { attempt: { id, testId: row.id, correct, total, percent, secondsUsed: req.body.secondsUsed } }, 201);
  }),
);

// ---------- list attempts ----------
router.get(
  "/:id/attempts",
  idParam(),
  asyncH(async (req, res) => {
    const row = await one("SELECT * FROM aptitude_tests WHERE id = ?", [req.params.id]);
    if (!row) throw new HttpError(404, "Test not found");
    if (req.user.role === "student") {
      const a = await one(
        "SELECT * FROM aptitude_attempts WHERE test_id = ? AND student_id = ?",
        [row.id, req.user.id],
      );
      ok(res, { attempts: a ? [shapeAttempt(a)] : [] });
      return;
    }
    if (req.user.role === "hr") {
      const c = await one("SELECT id FROM companies WHERE hr_user_id = ?", [req.user.id]);
      if (!c || c.id !== row.company_id) throw new HttpError(403, "Forbidden");
    }
    const rows = await query(
      `SELECT a.*, u.name AS student_name FROM aptitude_attempts a JOIN users u ON u.id = a.student_id WHERE a.test_id = ? ORDER BY a.percent DESC, a.taken_at`,
      [row.id],
    );
    ok(res, { attempts: rows.map((r) => ({ ...shapeAttempt(r), studentName: r.student_name })) });
  }),
);

function shapeAttempt(r: any) {
  return {
    id: r.id,
    testId: r.test_id,
    studentId: r.student_id,
    studentName: r.student_name || r.studentName,
    correct: r.correct,
    total: r.total,
    percent: Number(r.percent),
    secondsUsed: r.seconds_used,
    takenAt: r.taken_at,
  };
}

// ---------- student's own attempts ----------
router.get(
  "/attempts/mine",
  requireRole("student"),
  asyncH(async (req, res) => {
    const rows = await query(
      `SELECT a.*, t.title AS test_title FROM aptitude_attempts a JOIN aptitude_tests t ON t.id = a.test_id WHERE a.student_id = ? ORDER BY a.taken_at DESC`,
      [req.user.id],
    );
    ok(res, {
      attempts: rows.map((r) => ({
        ...shapeAttempt(r),
        testTitle: r.test_title,
      })),
    });
  }),
);

export default router;
