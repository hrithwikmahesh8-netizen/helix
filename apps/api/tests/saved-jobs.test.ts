import { test, before, after, describe } from "node:test";
import assert from "node:assert/strict";
import { setup, teardown, api, login, query } from "./helpers.js";

let student, hr;
before(async () => {
  await setup();
  [student, hr] = await Promise.all([login("aarav@demo.edu"), login("hr.nova@demo.edu")]);
});
after(teardown);

describe("saved jobs persistence", () => {
  let jobId;
  before(async () => {
    const rows = await query("SELECT id FROM jobs WHERE status='open' LIMIT 1");
    jobId = rows[0].id;
  });

  test("GET /api/jobs/saved returns empty list initially", async () => {
    const r = await api.get("/api/jobs/saved", student);
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.data.jobIds, []);
  });

  test("POST /api/jobs/:id/save saves a job (201)", async () => {
    const r = await api.post(`/api/jobs/${jobId}/save`, student);
    assert.equal(r.status, 201);
  });

  test("saved job appears in GET /api/jobs/saved", async () => {
    const r = await api.get("/api/jobs/saved", student);
    assert.equal(r.status, 200);
    assert.ok(r.body.data.jobIds.includes(jobId));
  });

  test("re-saving is idempotent", async () => {
    const r = await api.post(`/api/jobs/${jobId}/save`, student);
    assert.equal(r.status, 201);
    const list = await api.get("/api/jobs/saved", student);
    assert.equal(list.body.data.jobIds.filter((x) => x === jobId).length, 1);
  });

  test("saving unknown job returns 404", async () => {
    const r = await api.post("/api/jobs/999999/save", student);
    assert.equal(r.status, 404);
  });

  test("DELETE /api/jobs/:id/save removes the saved job", async () => {
    const r = await api.del(`/api/jobs/${jobId}/save`, student);
    assert.equal(r.status, 200);
    const list = await api.get("/api/jobs/saved", student);
    assert.ok(!list.body.data.jobIds.includes(jobId));
  });

  test("non-student roles are forbidden", async () => {
    assert.equal((await api.get("/api/jobs/saved", hr)).status, 403);
    assert.equal((await api.post(`/api/jobs/${jobId}/save`, hr)).status, 403);
    assert.equal((await api.del(`/api/jobs/${jobId}/save`, hr)).status, 403);
  });

  test("unauthenticated requests are rejected", async () => {
    assert.equal((await api.get("/api/jobs/saved")).status, 401);
  });
});
