import { test, before, after, describe } from "node:test";
import assert from "node:assert/strict";
import { setup, teardown, api, login, request, app, auth, query, future } from "./helpers.js";

let placement, admin, aarav, rohan, diya, hr;
before(async () => {
  await setup();
  [placement, admin, aarav, rohan, diya, hr] = await Promise.all(
    [
      "placement@demo.edu",
      "admin@demo.edu",
      "aarav@demo.edu",
      "rohan@demo.edu",
      "diya@demo.edu",
      "hr.nova@demo.edu",
    ].map((e) => login(e)),
  );
});
after(teardown);

const drive = (o = {}) => ({
  title: "Test Drive",
  description: "x",
  venue: "Hall 1",
  date: future(7),
  minCgpa: 7.5,
  eligibleDepartments: ["Computer Science"],
  eligibleYears: [2026],
  ...o,
});

describe("placement drives", () => {
  let id;
  test("placement cell creates a drive; students cannot", async () => {
    assert.equal((await api.post("/api/placement/drives", aarav, drive())).status, 403);
    assert.equal((await api.post("/api/placement/drives", hr, drive())).status, 403);
    const r = await api.post("/api/placement/drives", placement, drive());
    assert.equal(r.status, 201);
    id = r.body.data.id;
    assert.equal(
      (await api.post("/api/placement/drives", placement, drive({ title: "x" }))).status,
      400,
    );
  });
  test("eligible student registers; duplicate is rejected", async () => {
    assert.equal((await api.post(`/api/placement/drives/${id}/register`, aarav)).status, 201);
    assert.equal((await api.post(`/api/placement/drives/${id}/register`, aarav)).status, 409);
  });
  test("ineligible students (CGPA/department) are blocked", async () => {
    const r = await api.post(`/api/placement/drives/${id}/register`, rohan);
    assert.equal(r.status, 422);
    assert.ok(r.body.details.length >= 1);
  });
  test("student view shows eligibility and registration state", async () => {
    const d = (await api.get("/api/placement/drives", aarav)).body.data.drives.find(
      (x) => x.id === id,
    );
    assert.equal(d.eligible, true);
    assert.ok(d.registration);
    assert.equal(
      (await api.get("/api/placement/drives", rohan)).body.data.drives.find((x) => x.id === id)
        .eligible,
      false,
    );
  });
  test("placement cell sees registrations + eligible students and records attendance/result", async () => {
    const det = (await api.get(`/api/placement/drives/${id}`, placement)).body.data;
    assert.equal(det.registrations.length, 1);
    assert.ok(det.eligibleStudents.some((s) => s.name === "Aarav Menon"));
    assert.ok(!det.eligibleStudents.some((s) => s.name === "Rohan Das"));
    const sid = det.registrations[0].studentId;
    assert.equal(
      (
        await api.patch(`/api/placement/drives/${id}/registrations/${sid}`, placement, {
          attended: true,
          result: "selected",
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await api.patch(`/api/placement/drives/${id}/registrations/${sid}`, aarav, {
          attended: true,
        })
      ).status,
      403,
    );
    const after = (await api.get(`/api/placement/drives/${id}`, placement)).body.data
      .registrations[0];
    assert.equal(after.attended, true);
    assert.equal(after.result, "selected");
  });
  test("cannot register for completed/cancelled drives; students can cancel registration", async () => {
    const done = (
      await query("SELECT id FROM placement_drives WHERE status='completed' LIMIT 1")
    )[0].id;
    assert.equal((await api.post(`/api/placement/drives/${done}/register`, diya)).status, 400);
    assert.equal((await api.del(`/api/placement/drives/${id}/register`, aarav)).status, 200);
  });
});

describe("job fairs, results, announcements", () => {
  test("fair CRUD, company list and registration", async () => {
    const cos = (await api.get("/api/placement/companies", placement)).body.data.companies;
    assert.ok(cos.length >= 3);
    const r = await api.post("/api/placement/fairs", placement, {
      title: "Spring Fair",
      venue: "Ground",
      date: future(20),
      companyIds: cos.map((c) => c.id),
    });
    assert.equal(r.status, 201);
    const f = (await api.get("/api/placement/fairs", rohan)).body.data.fairs.find(
      (x) => x.id === r.body.data.id,
    );
    assert.equal(f.companyCount, cos.length);
    assert.equal((await api.post(`/api/placement/fairs/${f.id}/register`, rohan)).status, 201);
    assert.equal((await api.post(`/api/placement/fairs/${f.id}/register`, rohan)).status, 409);
    const sid = (await query('SELECT id FROM users WHERE email="rohan@demo.edu"'))[0].id;
    assert.equal(
      (
        await api.patch(`/api/placement/fairs/${f.id}/registrations/${sid}`, placement, {
          attended: true,
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await api.post("/api/placement/fairs", aarav, {
          title: "Nope fair",
          venue: "x",
          date: future(5),
        })
      ).status,
      403,
    );
  });
  test("placement results can be recorded and appear in analytics", async () => {
    const sid = (await query('SELECT id FROM users WHERE email="aarav@demo.edu"'))[0].id;
    const cid = (await query('SELECT id FROM companies WHERE name LIKE "Nova%"'))[0].id;
    assert.equal(
      (
        await api.post("/api/placement/results", placement, {
          studentId: sid,
          companyId: cid,
          result: "offered",
          packageLpa: 7.5,
        })
      ).status,
      201,
    );
    const a = (await api.get("/api/placement/analytics", placement)).body.data;
    assert.ok(a.totals.placed >= 5);
    assert.ok(a.byCompany.some((c) => /Nova/.test(c.company)));
    assert.ok(a.byDepartment.length >= 3 && a.byYear.length >= 2);
    assert.ok(a.byDepartment.every((d) => d.placed <= d.students));
    const pending = (await query('SELECT id FROM companies WHERE name LIKE "Pending%"'))[0].id;
    assert.equal(
      (
        await api.post("/api/placement/results", placement, {
          studentId: sid,
          companyId: pending,
          result: "offered",
        })
      ).status,
      400,
      "unapproved company",
    );
  });
  test("announcements: placement can publish and students are notified; students cannot publish", async () => {
    assert.equal(
      (await api.post("/api/announcements", aarav, { title: "Hi", body: "spam" })).status,
      403,
    );
    assert.equal(
      (
        await api.post("/api/announcements", placement, {
          title: "Holiday",
          body: "Office closed Friday",
          audience: "student",
        })
      ).status,
      201,
    );
    assert.ok(
      (await api.get("/api/announcements", aarav)).body.data.announcements.some(
        (a) => a.title === "Holiday",
      ),
    );
    assert.ok(
      !(await api.get("/api/announcements", hr)).body.data.announcements.some(
        (a) => a.title === "Holiday",
      ),
      "audience respected",
    );
    assert.ok(
      (await api.get("/api/notifications", aarav)).body.data.notifications.some((n) =>
        /Holiday/.test(n.title),
      ),
    );
  });
  test("CSV reports download for placement staff only, with safe cells", async () => {
    const r = await request(app).get("/api/placement/reports/students.csv").set(auth(placement));
    assert.equal(r.status, 200);
    assert.match(r.headers["content-type"], /text\/csv/);
    assert.match(r.text, /Name,Email,Roll No/);
    assert.ok(r.text.includes("Aarav Menon"));
    assert.equal(
      (await request(app).get("/api/placement/reports/students.csv").set(auth(aarav))).status,
      403,
    );
    assert.equal(
      (await request(app).get("/api/placement/reports/nope.csv").set(auth(placement))).status,
      404,
    );
    await query("UPDATE users SET name='=HYPERLINK(\"http://evil\")' WHERE email='dev@demo.edu'");
    const r2 = await request(app).get("/api/placement/reports/students.csv").set(auth(admin));
    assert.ok(r2.text.includes(`"'=HYPERLINK`), "formula injection neutralised");
    for (const t of ["applications", "placements", "drive-registrations"])
      assert.equal(
        (await request(app).get(`/api/placement/reports/${t}.csv`).set(auth(placement))).status,
        200,
      );
  });
  test("placement can record interview attendance", async () => {
    const iv = (await api.get("/api/placement/interviews", placement)).body.data.interviews;
    assert.ok(iv.length >= 2);
    assert.equal(
      (
        await api.patch(`/api/applications/interviews/${iv[0].id}/attendance`, placement, {
          attended: true,
        })
      ).status,
      200,
    );
  });
});
