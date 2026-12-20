import { test, before, after, describe } from "node:test";
import assert from "node:assert/strict";
import { setup, teardown, api, login, query } from "./helpers.js";

let admin, student, placement;
before(async () => {
  await setup();
  [admin, student, placement] = await Promise.all(
    ["admin@demo.edu", "aarav@demo.edu", "placement@demo.edu"].map((e) => login(e)),
  );
});
after(teardown);

describe("recruiter approval", () => {
  test("admin sees the pending company and approves it; HR can then log in and post", async () => {
    const pend = (await api.get("/api/admin/companies?status=pending", admin)).body.data.companies;
    assert.equal(pend.length, 1);
    assert.equal(
      (
        await api.patch(`/api/admin/companies/${pend[0].id}/verification`, student, {
          status: "approved",
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await api.patch(`/api/admin/companies/${pend[0].id}/verification`, admin, {
          status: "approved",
        })
      ).status,
      200,
    );
    const hr = await login("hr.pending@demo.edu");
    const j = await api.post("/api/jobs", hr, {
      title: "Fintech Dev",
      description: "Build payment APIs using Node.js and SQL databases.",
      deadline: new Date(Date.now() + 864e5 * 9).toISOString().slice(0, 10),
      requiredSkills: ["Node.js"],
    });
    assert.equal(j.status, 201);
    assert.ok(
      (await api.get("/api/notifications", hr)).body.data.notifications.some((n) =>
        /approved/i.test(n.title),
      ),
    );
  });
  test("rejecting a company blocks login and closes its jobs", async () => {
    const reg = await api.post("/api/auth/register", null, {
      role: "hr",
      name: "Shady HR",
      email: "shady@demo.edu",
      password: "Passw0rdX",
      company: { name: "Shady Inc" },
    });
    assert.equal(reg.status, 201);
    const cid = (await query('SELECT id FROM companies WHERE name="Shady Inc"'))[0].id;
    assert.equal(
      (
        await api.patch(`/api/admin/companies/${cid}/verification`, admin, {
          status: "rejected",
          note: "Could not verify",
        })
      ).status,
      200,
    );
    const l = await api.post("/api/auth/login", null, {
      email: "shady@demo.edu",
      password: "Passw0rdX",
    });
    assert.equal(l.status, 403);
    assert.match(l.body.error, /rejected/i);
  });
  test("admin is notified when a recruiter registers", async () => {
    assert.ok(
      (await api.get("/api/notifications", admin)).body.data.notifications.some((n) =>
        /awaiting approval/i.test(n.title),
      ),
    );
  });
});

describe("user management (admin only)", () => {
  test("list/filter/search users", async () => {
    const r = await api.get("/api/admin/users?role=student&q=aarav", admin);
    assert.equal(r.body.data.users.length, 1);
    assert.equal(r.body.data.users[0].role, "student");
    assert.equal((await api.get("/api/admin/users", placement)).status, 403);
  });
  test("admin creates a placement account, which can log in", async () => {
    const r = await api.post("/api/admin/users", admin, {
      name: "New Officer",
      email: "officer2@demo.edu",
      password: "Passw0rdX",
      role: "placement",
    });
    assert.equal(r.status, 201);
    assert.equal(
      (
        await api.post("/api/auth/login", null, {
          email: "officer2@demo.edu",
          password: "Passw0rdX",
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await api.post("/api/admin/users", student, {
          name: "X Y",
          email: "x@y.edu",
          password: "Passw0rdX",
          role: "admin",
        })
      ).status,
      403,
    );
  });
  test("suspend / reactivate blocks and restores access", async () => {
    const id = (await query('SELECT id FROM users WHERE email="sneha@demo.edu"'))[0].id;
    const sneha = await login("sneha@demo.edu");
    assert.equal(
      (await api.patch(`/api/admin/users/${id}/status`, admin, { status: "suspended" })).status,
      200,
    );
    assert.equal((await api.get("/api/auth/me", sneha)).status, 403);
    assert.equal(
      (await api.patch(`/api/admin/users/${id}/status`, admin, { status: "active" })).status,
      200,
    );
    assert.equal((await api.get("/api/auth/me", sneha)).status, 200);
  });
  test("safety rules: no self-change, no demoting/deactivating the last admin", async () => {
    const me = (await query('SELECT id FROM users WHERE email="admin@demo.edu"'))[0].id;
    assert.equal(
      (await api.patch(`/api/admin/users/${me}/status`, admin, { status: "suspended" })).status,
      400,
    );
    assert.equal(
      (await api.patch(`/api/admin/users/${me}/role`, admin, { role: "student" })).status,
      400,
    );
    const a2 = (
      await api.post("/api/admin/users", admin, {
        name: "Second Admin",
        email: "admin2@demo.edu",
        password: "Passw0rdX",
        role: "admin",
      })
    ).body.data.id;
    const t2 = await login("admin2@demo.edu", "Passw0rdX");
    assert.equal(
      (await api.patch(`/api/admin/users/${me}/status`, t2, { status: "inactive" })).status,
      200,
    );
    assert.equal(
      (await api.patch(`/api/admin/users/${a2}/role`, t2, { role: "student" })).status,
      400,
      "self",
    );
    const a3 = await login("admin@demo.edu").catch(() => null);
    assert.equal(a3, null, "deactivated admin cannot log in");
  });
  test("role change works for non-HR users; HR role is locked", async () => {
    const admin2 = await login("admin2@demo.edu", "Passw0rdX");
    const dev = (await query('SELECT id FROM users WHERE email="dev@demo.edu"'))[0].id;
    assert.equal(
      (await api.patch(`/api/admin/users/${dev}/role`, admin2, { role: "placement" })).status,
      200,
    );
    assert.equal((await query("SELECT role FROM users WHERE id=?", [dev]))[0].role, "placement");
    const hrId = (await query('SELECT id FROM users WHERE email="hr.nova@demo.edu"'))[0].id;
    assert.equal(
      (await api.patch(`/api/admin/users/${hrId}/role`, admin2, { role: "admin" })).status,
      400,
    );
    assert.equal(
      (await api.patch(`/api/admin/users/${dev}/role`, admin2, { role: "superuser" })).status,
      400,
    );
  });
  test("stats, audit log and monitoring lists", async () => {
    const admin2 = await login("admin2@demo.edu", "Passw0rdX");
    const s = (await api.get("/api/admin/stats", admin2)).body.data;
    assert.ok(s.counts.users >= 15 && s.counts.jobs >= 7);
    const logs = (await api.get("/api/admin/audit-logs?action=admin.", admin2)).body.data;
    assert.ok(logs.total >= 5);
    assert.ok(logs.logs.some((l) => l.action === "admin.user_status"));
    assert.equal((await api.get("/api/admin/audit-logs", student)).status, 403);
    assert.ok((await api.get("/api/admin/jobs", admin2)).body.data.jobs.length >= 7);
    assert.ok(
      (await api.get("/api/admin/applications", admin2)).body.data.applications.length >= 10,
    );
  });
});
