import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { setup, teardown, api, login, one, query } from "./helpers.js";

before(async () => {
  await setup();
});

after(teardown);

test("forgot password responds the same for unknown emails", async () => {
  const r = await api.post("/api/auth/forgot-password", undefined, { email: "nobody@demo.edu" });
  assert.equal(r.status, 200);
  assert.match(r.body.data.message, /reset link/i);
});

test("reset password rejects an invalid token", async () => {
  const r = await api.post("/api/auth/reset-password", undefined, {
    token: "not-a-real-token",
    password: "NewPass123",
  });
  assert.equal(r.status, 400);
});

test("reset password changes the password and allows login", async () => {
  const user = await one("SELECT id FROM users WHERE email = ?", ["aarav@demo.edu"]);
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  await query("DELETE FROM password_reset_tokens WHERE user_id = ?", [user.id]);
  await query(
    "INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?,?, DATE_ADD(NOW(), INTERVAL 1 HOUR))",
    [user.id, tokenHash],
  );

  const r = await api.post("/api/auth/reset-password", undefined, {
    token,
    password: "NewPass123",
  });
  assert.equal(r.status, 200);

  const session = await login("aarav@demo.edu", "NewPass123");
  assert.ok(session.cookie);
});
