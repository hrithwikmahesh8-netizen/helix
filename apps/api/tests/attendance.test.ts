import { test, before, after, describe } from "node:test";
import assert from "node:assert/strict";
import { setup, teardown, api, login, query, future } from "./helpers.js";

let placement, student, other;
before(async () => {
  await setup();
  [placement, student, other] = await Promise.all([
    login("placement@demo.edu"),
    login("aarav@demo.edu"),
    login("rohan@demo.edu"),
  ]);
});
after(teardown);

describe("drive attendance", () => {
  let driveId, studentId;
  before(async () => {
    const r = await api.post("/api/placement/drives", placement, {
      title: "Attendance Drive",
      venue: "Hall 1",
      date: future(7),
      minCgpa: 0,
      eligibleDepartments: [],
      eligibleYears: [],
    });
    driveId = r.body.data.id;
    await api.post(`/api/placement/drives/${driveId}/register`, student);
    studentId = (await query('SELECT id FROM users WHERE email="aarav@demo.edu"'))[0].id;
  });

  test("placement can mark a registered student attended", async () => {
    const r = await api.patch(`/api/placement/drives/${driveId}/registrations/${studentId}`, placement, {
      attended: true,
    });
    assert.equal(r.status, 200);
    const det = (await api.get(`/api/placement/drives/${driveId}`, placement)).body.data;
    assert.equal(det.registrations[0].attended, true);
  });

  test("attended count appears in the drive list", async () => {
    const list = (await api.get("/api/placement/drives", placement)).body.data.drives;
    const d = list.find((x) => x.id === driveId);
    assert.equal(d.attended, 1);
  });

  test("student cannot mark attendance", async () => {
    const r = await api.patch(`/api/placement/drives/${driveId}/registrations/${studentId}`, student, {
      attended: false,
    });
    assert.equal(r.status, 403);
  });

  test("unmarking updates the count", async () => {
    await api.patch(`/api/placement/drives/${driveId}/registrations/${studentId}`, placement, {
      attended: false,
    });
    const list = (await api.get("/api/placement/drives", placement)).body.data.drives;
    const d = list.find((x) => x.id === driveId);
    assert.equal(d.attended, 0);
  });
});

describe("fair attendance", () => {
  let fairId, studentId;
  before(async () => {
    const cos = (await api.get("/api/placement/companies", placement)).body.data.companies;
    const r = await api.post("/api/placement/fairs", placement, {
      title: "Attendance Fair",
      venue: "Ground",
      date: future(20),
      companyIds: cos.slice(0, 1).map((c) => c.id),
    });
    fairId = r.body.data.id;
    await api.post(`/api/placement/fairs/${fairId}/register`, student);
    studentId = (await query('SELECT id FROM users WHERE email="aarav@demo.edu"'))[0].id;
  });

  test("placement can mark a registered student attended", async () => {
    const r = await api.patch(`/api/placement/fairs/${fairId}/registrations/${studentId}`, placement, {
      attended: true,
    });
    assert.equal(r.status, 200);
    const regs = (await api.get(`/api/placement/fairs/${fairId}/registrations`, placement)).body.data
      .registrations;
    assert.equal(regs[0].attended, true);
  });

  test("attended count appears in the fair list", async () => {
    const list = (await api.get("/api/placement/fairs", placement)).body.data.fairs;
    const f = list.find((x) => x.id === fairId);
    assert.equal(f.attended, 1);
  });

  test("unmarking updates the count", async () => {
    await api.patch(`/api/placement/fairs/${fairId}/registrations/${studentId}`, placement, {
      attended: false,
    });
    const list = (await api.get("/api/placement/fairs", placement)).body.data.fairs;
    const f = list.find((x) => x.id === fairId);
    assert.equal(f.attended, 0);
  });
});
