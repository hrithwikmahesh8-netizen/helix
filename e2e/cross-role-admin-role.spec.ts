import { test, expect, type BrowserContext, type Page } from "@playwright/test";

const API = "http://127.0.0.1:4000/api";
const PW = "Demo@12345";
const TARGET_EMAIL = "dev@demo.edu";

async function login(page: Page, email: string, url: RegExp) {
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PW);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(url, { timeout: 15_000 });
}

async function authHeaders(ctx: BrowserContext) {
  const cookies = await ctx.cookies();
  const csrf = cookies.find((c) => c.name === "helix_csrf")?.value;
  return csrf ? { "X-CSRF-Token": csrf } : {};
}

type AdminUser = { id: number; email: string; role: string };
type AuditLog = { entityId: number | string; details: string; user: string };

async function findUser(page: Page, headers: Record<string, string>) {
  const res = await page.request.get(`${API}/admin/users?q=${encodeURIComponent(TARGET_EMAIL)}`, {
    headers,
  });
  const body = await res.json();
  const users: AdminUser[] = body?.data?.users ?? body?.users ?? [];
  return users.find((u) => u.email === TARGET_EMAIL);
}

test("cross-role: admin changes a user's role and the user sees a new workspace; audit log records it", async ({
  browser,
}) => {
  test.setTimeout(90_000);

  // --- Admin logs in and changes Dev Patel from Student to Placement Cell ---
  const adminCtx = await browser.newContext();
  const adminPage = await adminCtx.newPage();
  await login(adminPage, "admin@demo.edu", /\/admin$/);
  const adminHeaders = await authHeaders(adminCtx);

  const dev = await findUser(adminPage, adminHeaders);
  if (!dev) throw new Error(`seed user ${TARGET_EMAIL} not found`);
  expect(dev.role).toBe("student");

  await adminPage.goto("/admin");
  await adminPage.waitForLoadState("networkidle");

  const roleSelect = adminPage.getByRole("combobox", { name: "Role for Dev Patel" });
  await expect(roleSelect).toBeVisible({ timeout: 10_000 });

  const rolePromise = adminPage.waitForResponse(
    (resp) =>
      resp.url().includes(`/admin/users/${dev.id}/role`) && resp.request().method() === "PATCH",
  );
  await roleSelect.click();
  await adminPage.getByRole("option", { name: "Placement Cell" }).click();
  expect((await rolePromise).ok()).toBeTruthy();
  await adminPage.waitForLoadState("networkidle");

  // --- The user logs in and lands in the placement workspace ---
  const devCtx = await browser.newContext();
  try {
    const devPage = await devCtx.newPage();
    await login(devPage, TARGET_EMAIL, /\/placement$/);
    await expect(devPage).toHaveURL(/\/placement$/);
    await expect(devPage.getByRole("link", { name: "Placement desk" })).toBeVisible({
      timeout: 10_000,
    });
  } finally {
    // --- Cleanup: always revert the role back to student, even if the login check fails ---
    await adminPage.request.patch(`${API}/admin/users/${dev.id}/role`, {
      headers: adminHeaders,
      data: { role: "student" },
    });
    await devCtx.close();
  }
  const after = await findUser(adminPage, adminHeaders);
  if (!after) throw new Error(`seed user ${TARGET_EMAIL} not found after revert`);
  expect(after.role).toBe("student");

  // --- Audit log: both role changes are recorded by the admin ---
  const auditRes = await adminPage.request.get(
    `${API}/admin/audit-logs?action=admin.user_role&limit=50`,
    { headers: adminHeaders },
  );
  const auditBody = await auditRes.json();
  const logs: AuditLog[] = auditBody?.data?.logs ?? auditBody?.logs ?? [];
  const mine = logs.filter((l) => Number(l.entityId) === Number(dev.id));
  expect(
    mine.some((l) => l.details === "student -> placement" && l.user === "admin@demo.edu"),
    "audit log has no student -> placement entry",
  ).toBeTruthy();
  expect(
    mine.some((l) => l.details === "placement -> student" && l.user === "admin@demo.edu"),
    "audit log has no placement -> student entry",
  ).toBeTruthy();

  await adminCtx.close();
});
