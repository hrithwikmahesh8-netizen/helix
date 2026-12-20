import { Router } from "express";
import fs from "node:fs";
import path from "node:path";
import { z, validate, idParam, optStr, strList } from "../middleware/validate.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { resumeUpload, verifyMagicBytes, uploadRoot } from "../middleware/upload.js";
import { one, query } from "../db/pool.js";
import { asyncH, ok, HttpError, toJson, parseJson } from "../utils/helpers.js";
import { analyseFile, packAnalysis, unpackAnalysis } from "../services/resumeService.js";
import { parseResume } from "../services/resumeParser.js";
import { computeAts } from "../services/ats.js";
import { canonicalList } from "../services/skills.js";
import { getJob } from "../services/jobService.js";
import { audit } from "../services/audit.js";

const router = Router();
router.use(authenticate);

const MAX_RESUMES = 20;

// Access control: owner, admin, or an HR user whose company received an application that used this resume.
async function resumeFor(req, id) {
  const r = await one("SELECT * FROM resumes WHERE id = ?", [id]);
  if (!r) throw new HttpError(404, "Resume not found");
  const { role, id: uid } = req.user;
  if (role === "admin" || (role === "student" && r.student_id === uid)) return r;
  if (role === "hr") {
    const link = await one(
      `SELECT a.id FROM applications a JOIN jobs j ON j.id = a.job_id JOIN companies c ON c.id = j.company_id
       WHERE a.resume_id = ? AND c.hr_user_id = ? LIMIT 1`,
      [id, uid],
    );
    if (link) return r;
  }
  throw new HttpError(404, "Resume not found"); // 404 (not 403) so IDs of other people's resumes are not confirmable
}

router.post(
  "/",
  requireRole("student"),
  (req, res, next) => resumeUpload(req, res, (err) => (err ? next(err) : next())),
  asyncH(async (req, res) => {
    const f = req.file;
    if (!f) throw new HttpError(400, 'Attach a PDF or DOCX file in the "resume" field');
    const discard = () => fs.promises.unlink(f.path).catch(() => {});
    try {
      if (!verifyMagicBytes(f.path, f.mimetype))
        throw new HttpError(
          400,
          "File content does not match its type. Upload a genuine PDF or DOCX file.",
        );
      const count = await one("SELECT COUNT(*) AS n FROM resumes WHERE student_id = ?", [
        req.user.id,
      ]);
      if (count.n >= MAX_RESUMES)
        throw new HttpError(
          400,
          `You can store at most ${MAX_RESUMES} resumes. Delete an old one first.`,
        );
    } catch (e) {
      await discard();
      throw e;
    }

    const ins = await query(
      "INSERT INTO resumes (student_id, original_name, stored_name, mime_type, size_bytes) VALUES (?,?,?,?,?)",
      [req.user.id, path.basename(f.originalname).slice(0, 255), f.filename, f.mimetype, f.size],
    );
    const resumeId = ins.insertId;
    const a = await analyseFile({ filePath: f.path, mime: f.mimetype });
    if (a.status === "ok") {
      const p = packAnalysis(a);
      await query(
        `INSERT INTO resume_analyses (resume_id, status, extracted_text, extracted_json, ats_score, breakdown_json, issues_json, recommendations_json)
       VALUES (?,?,?,?,?,?,?,?)`,
        [
          resumeId,
          "ok",
          a.text,
          p.extracted_json,
          p.ats_score,
          p.breakdown_json,
          p.issues_json,
          p.recommendations_json,
        ],
      );
    } else {
      await query(
        "INSERT INTO resume_analyses (resume_id, status, status_message, extracted_text) VALUES (?,?,?,?)",
        [resumeId, a.status, a.message, a.text || null],
      );
    }
    await audit(req, "resume.upload", "resume", resumeId, `status=${a.status}`);
    const row = await one("SELECT * FROM resume_analyses WHERE resume_id = ?", [resumeId]);
    ok(
      res,
      {
        resume: { id: resumeId, originalName: f.originalname, sizeBytes: f.size },
        analysis: unpackAnalysis(row),
      },
      201,
    );
  }),
);

router.get(
  "/",
  requireRole("student"),
  asyncH(async (req, res) => {
    const rows = await query(
      `SELECT r.id, r.original_name, r.size_bytes, r.created_at, ra.status, ra.ats_score FROM resumes r
     LEFT JOIN resume_analyses ra ON ra.resume_id = r.id WHERE r.student_id = ? ORDER BY r.created_at DESC, r.id DESC`,
      [req.user.id],
    );
    ok(res, {
      resumes: rows.map((r) => ({
        id: r.id,
        originalName: r.original_name,
        sizeBytes: r.size_bytes,
        createdAt: r.created_at,
        status: r.status,
        atsScore: r.ats_score,
      })),
    });
  }),
);

// Latest readable resume for the signed-in student: original name + extracted text.
// Used by the resume lab to show the resume that is already stored.
router.get(
  "/latest",
  requireRole("student"),
  asyncH(async (req, res) => {
    const row = await one(
      `SELECT r.id, r.original_name, r.created_at, ra.extracted_text, ra.ats_score
     FROM resumes r JOIN resume_analyses ra ON ra.resume_id = r.id
     WHERE r.student_id = ? AND ra.status = 'ok' ORDER BY r.created_at DESC, r.id DESC LIMIT 1`,
      [req.user.id],
    );
    if (!row) {
      ok(res, { resume: null });
      return;
    }
    ok(res, {
      resume: {
        id: row.id,
        originalName: row.original_name,
        createdAt: row.created_at,
        text: row.extracted_text || "",
        atsScore: row.ats_score,
      },
    });
  }),
);

router.get(
  "/:id",
  idParam(),
  asyncH(async (req, res) => {
    const r = await resumeFor(req, req.params.id);
    const row = await one("SELECT * FROM resume_analyses WHERE resume_id = ?", [r.id]);
    const analysis = unpackAnalysis(row);
    if (analysis && req.user.role === "hr") delete analysis.extracted?.uncertain; // recruiters see parsed facts, not the student's review notes
    ok(res, {
      resume: {
        id: r.id,
        originalName: r.original_name,
        sizeBytes: r.size_bytes,
        createdAt: r.created_at,
      },
      analysis,
    });
  }),
);

// Tailored ATS estimate for a specific job (does not overwrite the stored general analysis).
router.get(
  "/:id/tailored",
  requireRole("student"),
  idParam(),
  asyncH(async (req, res) => {
    const r = await resumeFor(req, req.params.id);
    const jobId = Number(req.query.jobId);
    if (!Number.isInteger(jobId) || jobId <= 0)
      throw new HttpError(400, "jobId query parameter is required");
    const job = await getJob(jobId);
    if (!job) throw new HttpError(404, "Job not found");
    const row = await one("SELECT * FROM resume_analyses WHERE resume_id = ?", [r.id]);
    if (!row || row.status !== "ok")
      throw new HttpError(400, row?.status_message || "This resume has no readable text");
    const an = unpackAnalysis(row);
    if (!an) throw new HttpError(400, "This resume has no readable text");
    const parsed = parseResume(
      row.extracted_text,
      an.extracted?.stats?.pages || 1,
      an.extracted?.stats,
    );
    const ats = computeAts({
      text: row.extracted_text,
      parsed,
      skillNames: an.effectiveSkills,
      job,
    });
    ok(res, { job: { id: job.id, title: job.title }, ats });
  }),
);

const correctionSchema = z.object({
  skills: strList(100).optional(),
  name: optStr(120),
  email: optStr(190),
  phone: optStr(30),
});
router.put(
  "/:id/extraction",
  requireRole("student"),
  idParam(),
  validate(correctionSchema),
  asyncH(async (req, res) => {
    const r = await resumeFor(req, req.params.id);
    const row = await one("SELECT * FROM resume_analyses WHERE resume_id = ?", [r.id]);
    if (!row || row.status !== "ok")
      throw new HttpError(400, "Nothing to correct: this resume could not be read");
    const corrected = { ...(parseJson(row.corrected_json, {}) || {}), ...req.body };
    if (req.body.skills) corrected.skills = canonicalList(req.body.skills);
    // Recompute ATS with the corrected skill list so the score reflects what the student confirmed.
    const extracted = parseJson(row.extracted_json, {});
    const parsed = parseResume(row.extracted_text, extracted.stats?.pages || 1, extracted.stats);
    const skillNames = corrected.skills ?? extracted.skills.map((s) => s.name);
    const ats = computeAts({ text: row.extracted_text, parsed, skillNames });
    await query(
      "UPDATE resume_analyses SET corrected_json=?, ats_score=?, breakdown_json=?, issues_json=?, recommendations_json=? WHERE id=?",
      [
        toJson(corrected),
        ats.score,
        toJson({
          components: ats.components,
          rating: ats.rating,
          context: ats.context,
          disclaimer: ats.disclaimer,
        }),
        toJson(ats.issues),
        toJson(ats.recommendations),
        row.id,
      ],
    );
    await audit(req, "resume.correct", "resume", r.id);
    const fresh = await one("SELECT * FROM resume_analyses WHERE id = ?", [row.id]);
    ok(res, { analysis: unpackAnalysis(fresh) });
  }),
);

router.get(
  "/:id/download",
  idParam(),
  asyncH(async (req, res) => {
    const r = await resumeFor(req, req.params.id);
    const full = path.join(uploadRoot, path.basename(r.stored_name)); // basename() blocks any path traversal
    if (!fs.existsSync(full)) throw new HttpError(404, "File is no longer available");
    await audit(req, "resume.download", "resume", r.id);
    res.setHeader("Content-Type", r.mime_type);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${encodeURIComponent(r.original_name)}"`,
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    fs.createReadStream(full).pipe(res);
  }),
);

router.delete(
  "/:id",
  requireRole("student"),
  idParam(),
  asyncH(async (req, res) => {
    const r = await resumeFor(req, req.params.id);
    await query("DELETE FROM resumes WHERE id = ?", [r.id]);
    await fs.promises.unlink(path.join(uploadRoot, path.basename(r.stored_name))).catch(() => {});
    await audit(req, "resume.delete", "resume", r.id);
    ok(res, { message: "Resume deleted" });
  }),
);

export default router;
