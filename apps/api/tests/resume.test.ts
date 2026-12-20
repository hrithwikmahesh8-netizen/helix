import { test, before, after, describe } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { setup, teardown, api, login, request, app, auth, SAMPLES, query } from "./helpers.js";
import { parseResume } from "../src/services/resumeParser.js";
import { computeAts } from "../src/services/ats.js";
import { extractSkills } from "../src/services/skills.js";

let tok;
before(async () => {
  await setup();
  tok = await login("dev@demo.edu");
});
after(teardown);
const up = (
  t: any,
  file: string | Buffer,
  name: string = typeof file === "string" ? path.basename(file) : "upload.pdf",
) => request(app).post("/api/resumes").set(auth(t)).attach("resume", file, name);

describe("resume upload validation", () => {
  test("DOCX upload returns parsed data, ATS score, components and recommendations", async () => {
    const r = await up(tok, path.join(SAMPLES, "aarav_menon.docx"));
    assert.equal(r.status, 201);
    const a = r.body.data.analysis;
    assert.equal(a.status, "ok");
    assert.ok(a.atsScore > 70 && a.atsScore <= 100);
    assert.equal(a.components.length, 4);
    assert.equal(Math.round(a.components.reduce((s, c) => s + c.weight, 0)), 100);
    assert.ok(a.extracted.skills.some((s) => s.name === "React"));
    assert.equal(a.extracted.details.email, "aarav.menon@example.com");
    assert.match(a.disclaimer, /not a guarantee/i);
  });
  test("PDF upload works", async () => {
    const r = await up(tok, path.join(SAMPLES, "aarav_menon.pdf"));
    assert.equal(r.status, 201);
    assert.equal(r.body.data.analysis.status, "ok");
  });
  test("wrong file types are rejected", async () => {
    assert.equal((await up(tok, Buffer.from("hello world"), "notes.txt")).status, 400);
    assert.equal((await up(tok, Buffer.from("MZ fake exe"), "virus.exe")).status, 400);
  });
  test("file with .pdf name but non-PDF content is rejected (magic bytes)", async () => {
    const r = await request(app)
      .post("/api/resumes")
      .set(auth(tok))
      .attach("resume", Buffer.from("not really a pdf at all"), {
        filename: "fake.pdf",
        contentType: "application/pdf",
      });
    assert.equal(r.status, 400);
    assert.match(r.body.error, /content/i);
  });
  test("oversized file is rejected", async () => {
    const big = Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(6 * 1024 * 1024, 65)]);
    const r = await request(app)
      .post("/api/resumes")
      .set(auth(tok))
      .attach("resume", big, { filename: "big.pdf", contentType: "application/pdf" });
    assert.equal(r.status, 400);
    assert.match(r.body.error, /too large/i);
  });
  test("scanned/image-only PDF yields a clear OCR message instead of a fake score", async () => {
    const r = await up(tok, path.join(SAMPLES, "scanned_image_only.pdf"));
    assert.equal(r.status, 201);
    assert.equal(r.body.data.analysis.status, "needs_ocr");
    assert.match(r.body.data.analysis.statusMessage, /OCR/);
    assert.equal(r.body.data.analysis.atsScore, null);
  });
  test("only students can upload; anonymous cannot", async () => {
    assert.equal(
      (await up(await login("hr.nova@demo.edu"), path.join(SAMPLES, "aarav_menon.docx"))).status,
      403,
    );
    assert.equal((await request(app).post("/api/resumes")).status, 401);
  });
  test("anonymous multipart upload gets 401 instead of resetting the connection", async () => {
    const file = Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(512 * 1024, 65)]);
    const r = await request(app)
      .post("/api/resumes")
      .attach("resume", file, { filename: "blocked.pdf", contentType: "application/pdf" });
    assert.equal(r.status, 401);
    assert.match(r.body.error, /Authentication required/i);
  });
  test("stored filename is generated, not the user-supplied name", async () => {
    const rows = await query(
      'SELECT stored_name, original_name FROM resumes WHERE student_id = (SELECT id FROM users WHERE email="dev@demo.edu")',
    );
    for (const r of rows) assert.match(r.stored_name, /^[0-9a-f-]{36}\.(pdf|docx)$/);
  });
});

describe("resume access control", () => {
  test("a student cannot read or download another student's resume", async () => {
    const other = await login("aarav@demo.edu");
    const mine = (await api.get("/api/resumes", tok)).body.data.resumes[0];
    assert.equal((await api.get(`/api/resumes/${mine.id}`, other)).status, 404);
    assert.equal((await api.get(`/api/resumes/${mine.id}/download`, other)).status, 404);
    assert.equal((await api.get(`/api/resumes/${mine.id}/download`, tok)).status, 200);
  });
  test("HR can access a resume only if that candidate applied to their company", async () => {
    const [{ resume_id }] = await query(
      "SELECT resume_id FROM applications a JOIN jobs j ON j.id=a.job_id JOIN companies c ON c.id=j.company_id WHERE c.name LIKE 'Orbit%' LIMIT 1",
    );
    assert.equal(
      (await api.get(`/api/resumes/${resume_id}`, await login("hr.orbit@demo.edu"))).status,
      200,
    );
    assert.equal(
      (await api.get(`/api/resumes/${resume_id}`, await login("hr.zenith@demo.edu"))).status,
      404,
    );
    assert.equal(
      (await api.get(`/api/resumes/${resume_id}/download`, await login("placement@demo.edu")))
        .status,
      404,
    );
  });
  test("student corrections change the effective skills and recompute ATS", async () => {
    const mine = (await api.get("/api/resumes", tok)).body.data.resumes.find(
      (r) => r.status === "ok",
    );
    const r = await api.put(`/api/resumes/${mine.id}/extraction`, tok, {
      skills: ["React", "Python"],
    });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.data.analysis.effectiveSkills.sort(), ["Python", "React"]);
    assert.ok(r.body.data.analysis.atsScore < mine.atsScore);
  });
});

describe("parser & ATS unit tests", () => {
  const strong = `Jane Roe\njane@example.com | +91 98765 43210\ngithub.com/jane | linkedin.com/in/jane\nSkills\nPython, Java, SQL, React, Node.js, Git, Docker, MySQL, REST API, MongoDB, HTML, CSS\nEducation\nB.Tech Computer Science, Demo University, 2022 - 2026, CGPA: 8.5/10\nProjects\nShop App\n• Built a React and Node.js store used by 500+ users.\n• Reduced API latency by 40% using Redis caching.\n• Designed MySQL schema and wrote 30 tests.\nExperience\nIntern, Acme\n• Developed 4 REST endpoints and optimized queries by 25%.\n• Automated deployment with Docker.\nCertifications\n• Python for Everybody`;
  test("extracts contact, sections and skills", () => {
    const p = parseResume(strong, 1);
    assert.equal(p.details.email, "jane@example.com");
    assert.ok(p.details.phone?.includes("98765"));
    assert.equal(p.details.name, "Jane Roe");
    assert.ok(
      p.sections.present.skills && p.sections.present.education && p.sections.present.projects,
    );
    assert.equal(p.education[0].cgpa, 8.5);
  });
  test("year ranges are not mistaken for phone numbers", () => {
    assert.equal(
      parseResume("Jo Doe\njo@example.com\nEducation\nB.Tech 2022 - 2026", 1).details.phone,
      null,
    );
  });
  test("strict one-letter skills only match inside a skills list", () => {
    assert.ok(
      !extractSkills("Received grade C in class and used R occasionally", "").some((s) =>
        ["C", "R"].includes(s.name),
      ),
    );
    assert.ok(extractSkills("x", "Python, C, R, Go").some((s) => s.name === "C"));
    assert.ok(!extractSkills("I know JavaScript only", "").some((s) => s.name === "Java"));
  });
  test("strong resume scores higher than a weak one, components sum to total", () => {
    const ps = parseResume(strong, 1),
      weak = "Bob\nI like computers and I made a thing.";
    const pw = parseResume(weak, 1);
    const a = computeAts({ text: strong, parsed: ps, skillNames: ps.skills.map((s) => s.name) });
    const b = computeAts({ text: weak, parsed: pw, skillNames: pw.skills.map((s) => s.name) });
    assert.ok(a.score > b.score + 30, `${a.score} vs ${b.score}`);
    assert.ok(Math.abs(a.components.reduce((s, c) => s + c.points, 0) - a.score) < 0.2);
    assert.ok(a.score >= 0 && a.score <= 100 && b.score >= 0);
    assert.ok(b.recommendations.length >= 3);
    assert.ok(b.recommendations.some((r) => /Skills/i.test(r)));
  });
  test("latest resume for the signed-in student returns name and extracted text", async () => {
    const r = await api.get("/api/resumes/latest", tok);
    assert.equal(r.status, 200);
    const res = r.body.data.resume;
    assert.ok(res, "seeded student has a resume");
    assert.match(res.originalName, /^aarav_menon\.(docx|pdf)$/);
    assert.ok(res.text.length > 100);
    assert.match(res.text, /Aarav/i);
  });
  test("latest resume is null for a student without a resume, and forbidden for HR", async () => {
    const hr = await login("hr.nova@demo.edu");
    assert.equal((await api.get("/api/resumes/latest", hr)).status, 403);
    const rows = await query(
      "SELECT u.email FROM users u JOIN student_profiles sp ON sp.user_id = u.id WHERE u.role = 'student' AND NOT EXISTS (SELECT 1 FROM resumes r WHERE r.student_id = u.id) LIMIT 1",
    );
    assert.ok(rows.length === 1, "seed has a student without a resume");
    const noResume = await login(rows[0].email);
    const r = await api.get("/api/resumes/latest", noResume);
    assert.equal(r.status, 200);
    assert.equal(r.body.data.resume, null);
  });
  test("job-tailored ATS uses the job's required skills", () => {
    const p = parseResume(strong, 1);
    const ats = computeAts({
      text: strong,
      parsed: p,
      skillNames: p.skills.map((s) => s.name),
      job: { title: "ML Role", requiredSkills: ["Python", "TensorFlow", "NLP"] },
    });
    assert.equal(ats.context.mode, "job-tailored");
    assert.deepEqual(ats.context.missingJobSkills.sort(), ["NLP", "TensorFlow"]);
  });
});
