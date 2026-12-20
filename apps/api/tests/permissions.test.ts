import { test, before, after, describe } from "node:test";
import assert from "node:assert/strict";
import { setup, teardown, api, login } from "./helpers.js";

let admin, student, hr;
before(async () => {
  await setup();
  [admin, student, hr] = await Promise.all([
    login("admin@demo.edu"),
    login("aarav@demo.edu"),
    login("hr.nova@demo.edu"),
  ]);
});
after(teardown);

describe("permission matrix persistence", () => {
  test("admin can read the permission matrix", async () => {
    const r = await api.get("/api/admin/permissions", admin);
    assert.equal(r.status, 200);
    assert.ok(r.body.data.permissions.student);
    assert.equal(r.body.data.permissions.student["Apply to jobs"], true);
  });

  test("admin can toggle a permission and it persists", async () => {
    const before = await api.get("/api/admin/permissions", admin);
    const cur = before.body.data.permissions.student["View analytics"];
    const r = await api.patch("/api/admin/permissions", admin, {
      role: "student",
      permission: "View analytics",
      enabled: !cur,
    });
    assert.equal(r.status, 200);
    const after = await api.get("/api/admin/permissions", admin);
    assert.equal(after.body.data.permissions.student["View analytics"], !cur);
  });

  test("admin can create a new permission entry", async () => {
    const r = await api.patch("/api/admin/permissions", admin, {
      role: "hr",
      permission: "Export reports",
      enabled: true,
    });
    assert.equal(r.status, 200);
    const list = await api.get("/api/admin/permissions", admin);
    assert.equal(list.body.data.permissions.hr["Export reports"], true);
  });

  test("non-admin roles are forbidden", async () => {
    assert.equal((await api.get("/api/admin/permissions", student)).status, 403);
    assert.equal((await api.get("/api/admin/permissions", hr)).status, 403);
    assert.equal(
      (
        await api.patch("/api/admin/permissions", student, {
          role: "student",
          permission: "Apply to jobs",
          enabled: false,
        })
      ).status,
      403,
    );
  });

  test("validation rejects bad payload", async () => {
    assert.equal(
      (
        await api.patch("/api/admin/permissions", admin, {
          role: "nope",
          permission: "X",
          enabled: true,
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await api.patch("/api/admin/permissions", admin, {
          role: "student",
          permission: "",
          enabled: true,
        })
      ).status,
      400,
    );
  });

  test("unauthenticated requests are rejected", async () => {
    assert.equal((await api.get("/api/admin/permissions")).status, 401);
  });
});
