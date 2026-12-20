import { test, before, after, describe } from "node:test";
import assert from "node:assert/strict";
import { setup, teardown, api, request, app, query } from "./helpers.js";

before(setup);
after(teardown);

describe("account lockout", () => {
  test("locks after 5 failed logins and returns 429", async () => {
    await api.post("/api/auth/register", null, {
      role: "student",
      name: "Lockout User",
      email: "lockout@demo.edu",
      password: "Passw0rdX",
      department: "Computer Science",
      degree: "B.Tech",
      cgpa: 8,
      graduationYear: 2026,
    });
    for (let i = 0; i < 5; i++) {
      const r = await api.post("/api/auth/login", null, {
        email: "lockout@demo.edu",
        password: "WrongPass1",
      });
      assert.equal(r.status, 401, `attempt ${i + 1} should be 401`);
    }
    const locked = await api.post("/api/auth/login", null, {
      email: "lockout@demo.edu",
      password: "WrongPass1",
    });
    assert.equal(locked.status, 429);
    // reset for hygiene
    await query("UPDATE users SET failed_login_count=0, locked_until=NULL WHERE email='lockout@demo.edu'");
  });
  test("correct password resets the counter", async () => {
    await api.post("/api/auth/register", null, {
      role: "student",
      name: "Counter User",
      email: "counter@demo.edu",
      password: "Passw0rdX",
      department: "Computer Science",
      degree: "B.Tech",
      cgpa: 8,
      graduationYear: 2026,
    });
    await api.post("/api/auth/login", null, { email: "counter@demo.edu", password: "WrongPass1" });
    const ok = await api.post("/api/auth/login", null, { email: "counter@demo.edu", password: "Passw0rdX" });
    assert.equal(ok.status, 200);
    const [u] = await query("SELECT failed_login_count, locked_until FROM users WHERE email='counter@demo.edu'");
    assert.equal(u.failed_login_count, 0);
    assert.equal(u.locked_until, null);
  });
});

describe("idempotency", () => {
  test("replays the cached response for a repeated key", async () => {
    const body = {
      role: "student",
      name: "Idem User",
      email: "idem@demo.edu",
      password: "Passw0rdX",
      department: "Computer Science",
      degree: "B.Tech",
      cgpa: 8,
      graduationYear: 2026,
    };
    const first = await request(app)
      .post("/api/auth/register")
      .set("Idempotency-Key", "idem-key-1")
      .send(body);
    assert.equal(first.status, 201);
    const second = await request(app)
      .post("/api/auth/register")
      .set("Idempotency-Key", "idem-key-1")
      .send(body);
    assert.equal(second.status, 201);
    assert.deepEqual(second.body, first.body);
    const rows = await query("SELECT COUNT(*) AS n FROM users WHERE email='idem@demo.edu'");
    assert.equal(rows[0].n, 1);
  });
  test("different keys create separate records", async () => {
    const base = {
      role: "student",
      name: "Idem User2",
      password: "Passw0rdX",
      department: "Computer Science",
      degree: "B.Tech",
      cgpa: 8,
      graduationYear: 2026,
    };
    const a = await request(app)
      .post("/api/auth/register")
      .set("Idempotency-Key", "idem-key-a")
      .send({ ...base, email: "idem-a@demo.edu" });
    const b = await request(app)
      .post("/api/auth/register")
      .set("Idempotency-Key", "idem-key-b")
      .send({ ...base, email: "idem-b@demo.edu" });
    assert.equal(a.status, 201);
    assert.equal(b.status, 201);
    assert.notEqual(a.body.data.userId, b.body.data.userId);
  });
});
