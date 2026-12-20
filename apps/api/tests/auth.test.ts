import { test, before, after, describe } from "node:test";
import assert from "node:assert/strict";
import { setup, teardown, api, login, request, app, query, config } from "./helpers.js";

before(setup);
after(teardown);

describe("registration & login", () => {
  test("student can register and log in with a session cookie", async () => {
    const r = await api.post("/api/auth/register", null, {
      role: "student",
      name: "Test Student",
      email: "new.student@demo.edu",
      password: "Passw0rdX",
      department: "Computer Science",
      degree: "B.Tech",
      cgpa: 8,
      graduationYear: 2026,
    });
    assert.equal(r.status, 201);
    const l = await api.post("/api/auth/login", null, {
      email: "new.student@demo.edu",
      password: "Passw0rdX",
    });
    assert.equal(l.status, 200);
    assert.equal(l.body.data.token, undefined);
    const cookies: string[] = (l.headers["set-cookie"] as any) || [];
    const session = cookies.find((value) => value.startsWith(`${config.session.cookieName}=`));
    assert.ok(session);
    assert.match(session, /HttpOnly/i);
    assert.match(session, /SameSite=Lax/i);
    assert.equal(l.body.data.user.role, "student");
    assert.equal(l.body.data.user.password_hash, undefined);
  });
  test("password is stored hashed (bcrypt), never plaintext", async () => {
    const [u] = await query("SELECT password_hash FROM users WHERE email = 'new.student@demo.edu'");
    assert.match(u.password_hash, /^\$2[aby]\$/);
    assert.notEqual(u.password_hash, "Passw0rdX");
  });
  test("duplicate email is rejected with 409", async () => {
    const r = await api.post("/api/auth/register", null, {
      role: "student",
      name: "Dup",
      email: "new.student@demo.edu",
      password: "Passw0rdX",
    });
    assert.equal(r.status, 409);
  });
  test("weak password / bad email / unknown role are rejected with 400", async () => {
    assert.equal(
      (
        await api.post("/api/auth/register", null, {
          role: "student",
          name: "Weak",
          email: "weak@demo.edu",
          password: "short1",
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await api.post("/api/auth/register", null, {
          role: "student",
          name: "NoDigits",
          email: "weak2@demo.edu",
          password: "onlyletters",
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await api.post("/api/auth/register", null, {
          role: "student",
          name: "Bad Email",
          email: "not-an-email",
          password: "Passw0rdX",
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await api.post("/api/auth/register", null, {
          role: "admin",
          name: "Hacker",
          email: "h@demo.edu",
          password: "Passw0rdX",
        })
      ).status,
      400,
      "public registration must not allow admin",
    );
    assert.equal(
      (
        await api.post("/api/auth/register", null, {
          role: "placement",
          name: "Hacker",
          email: "h2@demo.edu",
          password: "Passw0rdX",
        })
      ).status,
      400,
    );
  });
  test("wrong password and unknown user both return the same 401", async () => {
    const a = await api.post("/api/auth/login", null, {
      email: "aarav@demo.edu",
      password: "WrongPass1",
    });
    const b = await api.post("/api/auth/login", null, {
      email: "nobody@demo.edu",
      password: "WrongPass1",
    });
    assert.equal(a.status, 401);
    assert.equal(b.status, 401);
    assert.equal(a.body.error, b.body.error);
  });
  test("SQL-injection style input cannot bypass login", async () => {
    const r = await api.post("/api/auth/login", null, {
      email: "' OR 1=1 --",
      password: "' OR '1'='1",
    });
    assert.ok([400, 401].includes(r.status));
  });
  test("recruiter registration is pending and cannot log in until approved", async () => {
    const r = await api.post("/api/auth/register", null, {
      role: "hr",
      name: "Hr Person",
      email: "hr.new@demo.edu",
      password: "Passw0rdX",
      company: { name: "NewCo", industry: "IT" },
    });
    assert.equal(r.status, 201);
    const l = await api.post("/api/auth/login", null, {
      email: "hr.new@demo.edu",
      password: "Passw0rdX",
    });
    assert.equal(l.status, 403);
    assert.match(l.body.error, /approval/i);
  });
});

describe("authentication & authorization", () => {
  test("protected routes need a session", async () => {
    assert.equal((await api.get("/api/auth/me")).status, 401);
    assert.equal((await api.get("/api/jobs")).status, 401);
    assert.equal((await api.get("/api/admin/users")).status, 401);
  });
  test("invalid or tampered session cookie is rejected", async () => {
    const session = await login("aarav@demo.edu");
    const badCookie = session.cookie.replace(
      new RegExp(`${config.session.cookieName}=[^;]+`),
      `${config.session.cookieName}=tampered`,
    );
    assert.equal(
      (await api.get("/api/auth/me", { cookie: badCookie, csrf: session.csrf })).status,
      401,
    );
    assert.equal(
      (
        await api.get("/api/auth/me", {
          cookie: `${config.session.cookieName}=garbage`,
          csrf: session.csrf,
        })
      ).status,
      401,
    );
  });
  test("mutating requests need a valid CSRF token", async () => {
    const session = await login("rohan@demo.edu");
    const r = await api.put(
      "/api/auth/password",
      { cookie: session.cookie, csrf: "wrong" },
      { currentPassword: "Demo@12345", newPassword: "Newpass123" },
    );
    assert.equal(r.status, 403);
    assert.match(r.body.error, /CSRF/i);
  });
  test("logout revokes the session", async () => {
    const session = await login("meera@demo.edu");
    assert.equal((await api.get("/api/auth/me", session)).status, 200);
    assert.equal((await api.post("/api/auth/logout", session, {})).status, 200);
    assert.equal((await api.get("/api/auth/me", session)).status, 401);
  });
  test("each role is blocked from other roles' endpoints", async () => {
    const student = await login("aarav@demo.edu"),
      hr = await login("hr.nova@demo.edu"),
      placement = await login("placement@demo.edu"),
      admin = await login("admin@demo.edu");
    assert.equal((await api.get("/api/admin/users", student)).status, 403);
    assert.equal((await api.get("/api/admin/users", hr)).status, 403);
    assert.equal((await api.get("/api/admin/users", placement)).status, 403);
    assert.equal((await api.get("/api/admin/users", admin)).status, 200);
    assert.equal((await api.get("/api/students/me", hr)).status, 403);
    assert.equal((await api.get("/api/recruiter/stats", student)).status, 403);
    assert.equal((await api.get("/api/placement/analytics", student)).status, 403);
    assert.equal((await api.get("/api/placement/analytics", placement)).status, 200);
    assert.equal((await api.post("/api/jobs", student, {})).status, 403);
  });
  test("suspended account loses access immediately even with a valid session", async () => {
    const session = await login("dev@demo.edu");
    assert.equal((await api.get("/api/auth/me", session)).status, 200);
    await query("UPDATE users SET status='suspended' WHERE email='dev@demo.edu'");
    assert.equal((await api.get("/api/auth/me", session)).status, 403);
    assert.equal(
      (await api.post("/api/auth/login", null, { email: "dev@demo.edu", password: "Demo@12345" }))
        .status,
      403,
    );
  });
  test("error responses never leak stack traces", async () => {
    const r = await request(app)
      .post("/api/auth/login")
      .set("Content-Type", "application/json")
      .send("{bad json");
    assert.equal(r.status, 400);
    assert.equal(JSON.stringify(r.body).includes("at "), false);
    assert.equal((await api.get("/api/does-not-exist")).status, 404);
  });
  test("password change requires the current password", async () => {
    const session = await login("sneha@demo.edu");
    assert.equal(
      (
        await api.put("/api/auth/password", session, {
          currentPassword: "nope",
          newPassword: "Newpass123",
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await api.put("/api/auth/password", session, {
          currentPassword: "Demo@12345",
          newPassword: "Newpass123",
        })
      ).status,
      200,
    );
    assert.equal(
      (await api.post("/api/auth/login", null, { email: "sneha@demo.edu", password: "Newpass123" }))
        .status,
      200,
    );
  });
  test("password change signs out other sessions", async () => {
    const first = await login("rohan@demo.edu");
    const second = await login("rohan@demo.edu");
    assert.equal(
      (
        await api.put("/api/auth/password", first, {
          currentPassword: "Demo@12345",
          newPassword: "Newpass123",
        })
      ).status,
      200,
    );
    assert.equal((await api.get("/api/auth/me", first)).status, 200);
    assert.equal((await api.get("/api/auth/me", second)).status, 401);
  });
});
