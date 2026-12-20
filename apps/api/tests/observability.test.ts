import { test, before, after, describe } from "node:test";
import assert from "node:assert/strict";
import { setup, teardown, api, login } from "./helpers.js";

let admin, student;
before(async () => {
  await setup();
  [admin, student] = await Promise.all([
    login("admin@demo.edu"),
    login("aarav@demo.edu"),
  ]);
});
after(teardown);

describe("observability: client error ingestion", () => {
  test("anyone can report a client error", async () => {
    const r = await api.post("/api/client-errors", null, {
      message: "boom",
      stack: "Error: boom\n at x",
      url: "http://localhost/x",
      userAgent: "test-agent",
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.message, "Error recorded");
  });

  test("reporting requires a message", async () => {
    const r = await api.post("/api/client-errors", null, {});
    assert.equal(r.status, 400);
  });

  test("admin can list, read and delete error logs", async () => {
    const before = (await api.get("/api/admin/error-logs", admin)).body.data;
    assert.ok(Array.isArray(before.logs));
    assert.ok(before.logs.length >= 1);

    const id = before.logs[0].id;
    const one = await api.get(`/api/admin/error-logs/${id}`, admin);
    assert.equal(one.status, 200);
    assert.equal(one.body.data.log.id, id);

    const del = await api.del(`/api/admin/error-logs/${id}`, admin);
    assert.equal(del.status, 200);
    assert.equal(del.body.data.message, "Deleted");

    const afterDel = await api.get(`/api/admin/error-logs/${id}`, admin);
    assert.equal(afterDel.status, 404);
  });

  test("non-admin cannot read error logs", async () => {
    assert.equal((await api.get("/api/admin/error-logs", student)).status, 403);
  });
});
