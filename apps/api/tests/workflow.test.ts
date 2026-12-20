import { test, before, after, describe } from "node:test";
import assert from "node:assert/strict";
import { setup, teardown, api, login, query, future, futureDate } from "./helpers.js";

let aarav, karthik, rohan, meera, novaHr, orbitHr, zenithHr;
before(async () => {
  await setup();
  [aarav, karthik, rohan, meera, novaHr, orbitHr, zenithHr] = await Promise.all(
    [
      "aarav@demo.edu",
      "karthik@demo.edu",
      "rohan@demo.edu",
      "meera@demo.edu",
      "hr.nova@demo.edu",
      "hr.orbit@demo.edu",
      "hr.zenith@demo.edu",
    ].map((e) => login(e)),
  );
});
after(teardown);

const jobBody = (o = {}) => ({
  title: "Test Engineer",
  description: "Test web apps using JavaScript, React and Git in an Agile team.",
  jobType: "job",
  location: "Kochi",
  minCgpa: 6,
  eligibleDegrees: ["B.Tech"],
  eligibleYears: [2026],
  deadline: futureDate(10),
  requiredSkills: ["JavaScript", "React"],
  ...o,
});
const jobId = async (title) => (await query("SELECT id FROM jobs WHERE title = ?", [title]))[0].id;

describe("recruiter job management", () => {
  let id;
  test("approved HR can create a job; skills are stored (explicit + extracted)", async () => {
    const r = await api.post("/api/jobs", novaHr, jobBody());
    assert.equal(r.status, 201);
    id = r.body.data.job.id;
    assert.ok(
      r.body.data.job.requiredSkills.includes("React") &&
        r.body.data.job.requiredSkills.includes("Git"),
    );
  });
  test("validation: short description, past deadline, bad salary range", async () => {
    assert.equal(
      (await api.post("/api/jobs", novaHr, jobBody({ description: "short" }))).status,
      400,
    );
    assert.equal(
      (await api.post("/api/jobs", novaHr, jobBody({ deadline: "2020-01-01" }))).status,
      400,
    );
    assert.equal(
      (await api.post("/api/jobs", novaHr, jobBody({ salaryMin: 500, salaryMax: 100 }))).status,
      400,
    );
  });
  test("students cannot post jobs; a pending company cannot post (cannot even log in)", async () => {
    assert.equal((await api.post("/api/jobs", aarav, jobBody())).status, 403);
    assert.equal(
      (
        await api.post("/api/auth/login", null, {
          email: "hr.pending@demo.edu",
          password: "Demo@12345",
        })
      ).status,
      403,
    );
  });
  test("HR cannot edit or delete another company's job", async () => {
    assert.equal((await api.put(`/api/jobs/${id}`, orbitHr, jobBody())).status, 403);
    assert.equal((await api.del(`/api/jobs/${id}`, orbitHr)).status, 403);
    assert.equal(
      (await api.put(`/api/jobs/${id}`, novaHr, jobBody({ title: "Test Engineer II" }))).status,
      200,
    );
  });
  test("job without applications can be deleted; with applications it cannot", async () => {
    const t = (await api.post("/api/jobs", novaHr, jobBody({ title: "Temp Job" }))).body.data.job
      .id;
    assert.equal((await api.del(`/api/jobs/${t}`, novaHr)).status, 200);
    assert.equal(
      (await api.del(`/api/jobs/${await jobId("Full Stack Developer")}`, novaHr)).status,
      409,
    );
  });
});

describe("applications", () => {
  let fullstack, appId;
  before(async () => {
    fullstack = await jobId("Full Stack Developer");
  });

  test("eligible student can apply to a second job; closed jobs and re-applying are refused", async () => {
    assert.equal(
      (await api.post("/api/applications", karthik, { jobId: await jobId("Java Backend Intern") }))
        .status,
      409,
      "already applied in seed data",
    );
    assert.equal(
      (await api.post("/api/applications", rohan, { jobId: await jobId("Web Developer Intern") }))
        .status,
      400,
      "closed job",
    );
    const ok = await api.post("/api/applications", karthik, {
      jobId: await jobId("Data Analyst"),
      coverNote: "Keen to learn",
    });
    assert.equal(ok.status, 201);
    assert.ok(ok.body.data.matchScore >= 0 && ok.body.data.matchScore <= 100);
  });
  test("duplicate applications are prevented", async () => {
    const first = await api.post("/api/applications", rohan, {
      jobId: await jobId("Robotics Software Intern"),
    });
    assert.equal(first.status, 409);
    const dup = await api.post("/api/applications", aarav, { jobId: fullstack });
    assert.equal(dup.status, 409);
    assert.equal(
      (
        await query(
          'SELECT COUNT(*) n FROM applications WHERE job_id=? AND student_id=(SELECT id FROM users WHERE email="aarav@demo.edu")',
          [fullstack],
        )
      )[0].n,
      1,
    );
  });
  test("ineligible students are blocked on the backend (CGPA / graduation year)", async () => {
    const ml = await jobId("ML Engineer Trainee"); // needs CGPA 8.0, B.Tech 2026
    const r = await api.post("/api/applications", karthik, { jobId: ml });
    assert.equal(r.status, 422);
    assert.ok(r.body.details.some((d) => /CGPA/i.test(d.label)));
    const r2 = await api.post("/api/applications", meera, {
      jobId: await jobId("Full Stack Developer"),
    });
    assert.equal(r2.status, 422);
    assert.ok(r2.body.details.some((d) => /year|CGPA/i.test(d.label)));
  });
  test("student must have a resume to apply", async () => {
    const t = await login("dev@demo.edu");
    const r = await api.post("/api/applications", t, { jobId: fullstack });
    assert.equal(r.status, 400);
    assert.match(r.body.error, /resume/i);
  });
  test("deadline passed is rejected even if status is open", async () => {
    const id = (
      await api.post(
        "/api/jobs",
        zenithHr,
        jobBody({ title: "Soon Expired", eligibleDegrees: [], eligibleYears: [] }),
      )
    ).body.data.job.id;
    await query("UPDATE jobs SET deadline = '2020-01-01' WHERE id = ?", [id]);
    const r = await api.post("/api/applications", rohan, { jobId: id });
    assert.equal(r.status, 400);
    assert.match(r.body.error, /deadline/i);
  });
  test("successful application: score stored, history + notifications created", async () => {
    const id = (
      await api.post(
        "/api/jobs",
        zenithHr,
        jobBody({
          title: "Python Tester",
          description: "Test automation with Python and Git.",
          requiredSkills: ["Python"],
          eligibleDegrees: [],
          eligibleYears: [],
          minCgpa: 6,
        }),
      )
    ).body.data.job.id;
    const r = await api.post("/api/applications", rohan, { jobId: id });
    assert.equal(r.status, 201);
    appId = r.body.data.applicationId;
    const [{ n }] = await query(
      'SELECT COUNT(*) n FROM application_status_history WHERE application_id = ? AND new_status="Applied"',
      [appId],
    );
    assert.equal(n, 1);
    const hrNotes = await api.get("/api/notifications", zenithHr);
    assert.ok(hrNotes.body.data.notifications.some((x) => /New application/.test(x.title)));
    assert.ok(
      (await api.get("/api/notifications", rohan)).body.data.notifications.some((x) =>
        /submitted/.test(x.title),
      ),
    );
  });
  test("students only see their own applications", async () => {
    const mine = await api.get("/api/applications/mine", rohan);
    assert.ok(mine.body.data.applications.every((a) => a.id));
    assert.equal((await api.get(`/api/applications/${appId}`, aarav)).status, 404);
    assert.equal((await api.get(`/api/applications/${appId}`, rohan)).status, 200);
    assert.equal(
      (await api.get(`/api/applications/${appId}`, novaHr)).status,
      404,
      "other company's HR",
    );
    assert.equal((await api.get(`/api/applications/${appId}`, zenithHr)).status, 200);
  });

  describe("status changes & interviews", () => {
    test("valid transitions work and are recorded; invalid ones are rejected", async () => {
      assert.equal(
        (await api.patch(`/api/applications/${appId}/status`, zenithHr, { status: "Selected" }))
          .status,
        400,
        "Applied -> Selected not allowed",
      );
      assert.equal(
        (await api.patch(`/api/applications/${appId}/status`, zenithHr, { status: "Under Review" }))
          .status,
        200,
      );
      assert.equal(
        (
          await api.patch(`/api/applications/${appId}/status`, zenithHr, {
            status: "Shortlisted",
            note: "Good fit",
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await api.patch(`/api/applications/${appId}/status`, zenithHr, {
            status: "Interview Scheduled",
          })
        ).status,
        400,
        "must use schedule action",
      );
      const h = await query(
        "SELECT new_status FROM application_status_history WHERE application_id=? ORDER BY id",
        [appId],
      );
      assert.deepEqual(
        h.map((x) => x.new_status),
        ["Applied", "Under Review", "Shortlisted"],
      );
    });
    test("other recruiters and students cannot change status", async () => {
      assert.equal(
        (await api.patch(`/api/applications/${appId}/status`, novaHr, { status: "Rejected" }))
          .status,
        404,
      );
      assert.equal(
        (await api.patch(`/api/applications/${appId}/status`, rohan, { status: "Selected" }))
          .status,
        403,
      );
    });
    test("interview scheduling: future time required, sets status, notifies student", async () => {
      assert.equal(
        (
          await api.post(`/api/applications/${appId}/interview`, zenithHr, {
            scheduledAt: "2020-01-01T10:00:00Z",
            mode: "online",
          })
        ).status,
        400,
      );
      const r = await api.post(`/api/applications/${appId}/interview`, zenithHr, {
        scheduledAt: future(3),
        mode: "online",
        location: "https://meet.example.com/x",
      });
      assert.equal(r.status, 201);
      assert.equal(
        (await api.get(`/api/applications/${appId}`, rohan)).body.data.status,
        "Interview Scheduled",
      );
      assert.ok(
        (await api.get("/api/notifications", rohan)).body.data.notifications.some((x) =>
          /Interview scheduled/.test(x.title),
        ),
      );
      const iv = (await api.get("/api/applications/interviews/mine", rohan)).body.data.interviews;
      assert.ok(iv.some((i) => i.applicationId === appId));
      const upd = await api.put(
        `/api/applications/interviews/${r.body.data.interview.id}`,
        zenithHr,
        { scheduledAt: future(5), mode: "in-person", location: "Room 4" },
      );
      assert.equal(upd.status, 200);
      assert.equal(upd.body.data.interview.mode, "in-person");
    });
    test("cannot schedule an interview for a non-shortlisted application", async () => {
      const other = (
        await query(
          'SELECT a.id FROM applications a JOIN jobs j ON j.id=a.job_id JOIN companies c ON c.id=j.company_id WHERE a.status="Applied" AND c.name LIKE "Nova%" LIMIT 1',
        )
      )[0].id;
      assert.equal(
        (
          await api.post(`/api/applications/${other}/interview`, novaHr, {
            scheduledAt: future(3),
            mode: "online",
          })
        ).status,
        400,
      );
    });
    test("Selected creates a placement result and notifies the student; terminal states are final", async () => {
      assert.equal(
        (await api.patch(`/api/applications/${appId}/status`, zenithHr, { status: "Selected" }))
          .status,
        200,
      );
      assert.equal(
        (
          await query(
            'SELECT COUNT(*) n FROM placement_results pr WHERE pr.student_id=(SELECT id FROM users WHERE email="rohan@demo.edu") AND pr.company_id=(SELECT id FROM companies WHERE name LIKE "Zenith%")',
          )
        )[0].n,
        1,
      );
      assert.ok(
        (await api.get("/api/notifications", rohan)).body.data.notifications.some((x) =>
          /SELECTED/.test(x.message),
        ),
      );
      assert.equal(
        (await api.patch(`/api/applications/${appId}/status`, zenithHr, { status: "Rejected" }))
          .status,
        400,
      );
    });
  });

  describe("ranked applicants", () => {
    test("applicants are ranked by match score; sort options work; scoped to owning company", async () => {
      const id = await jobId("Full Stack Developer");
      await query("UPDATE jobs SET deadline=? WHERE id=?", [futureDate(30), id]);
      const r = await api.get(`/api/jobs/${id}/applicants?sort=match`, novaHr);
      assert.equal(r.status, 200);
      const sc = r.body.data.applicants.map((a) => a.matchScore);
      assert.ok(sc.length >= 2);
      assert.deepEqual(
        [...sc].sort((a, b) => b - a),
        sc,
      );
      assert.equal(r.body.data.applicants[0].rank, 1);
      assert.ok(
        r.body.data.applicants[0].atsScore !== undefined &&
          Array.isArray(r.body.data.applicants[0].missingSkills),
      );
      assert.equal((await api.get(`/api/jobs/${id}/applicants?sort=date`, novaHr)).status, 200);
      assert.equal((await api.get(`/api/jobs/${id}/applicants`, orbitHr)).status, 403);
      assert.equal((await api.get(`/api/jobs/${id}/applicants`, aarav)).status, 403);
    });
  });
});
