import { test, expect } from "@playwright/test";

const API = "http://127.0.0.1:4000/api";
const PW = "Demo@12345";

type Company = { id: number; name: string };

test("cross-role: admin approves a company and the recruiter can log in", async ({ browser }) => {
  // --- Admin logs in and reverts the demo company to a rejected state first,
  //     so the approval flow is repeatable even if a previous run left it approved.
  const adminCtx = await browser.newContext();
  const adminPage = await adminCtx.newPage();

  await adminPage.goto("/login");
  await adminPage.waitForLoadState("networkidle");
  await adminPage.getByLabel("Email").fill("admin@demo.edu");
  await adminPage.getByLabel("Password").fill(PW);
  await adminPage.getByRole("button", { name: "Sign in" }).click();
  await adminPage.waitForURL(/\/admin$/, { timeout: 15_000 });

  const adminCookies = await adminCtx.cookies();
  const csrf0 = adminCookies.find((c) => c.name === "helix_csrf")?.value;
  const headers0 = csrf0 ? { "X-CSRF-Token": csrf0 } : {};
  const compRes0 = await adminPage.request.get(`${API}/admin/companies`, { headers: headers0 });
  const compBody0 = await compRes0.json();
  const companies0 = (compBody0?.companies ?? compBody0?.data?.companies ?? []) as Company[];
  const pendingCo0 = companies0.find((c) => c.name === "PendingCo Labs (Demo)");
  if (pendingCo0) {
    await adminPage.request.patch(`${API}/admin/companies/${pendingCo0.id}/verification`, {
      headers: headers0,
      data: { status: "rejected" },
    });
  }

  // --- Admin approves the company ---
  await adminPage.goto("/admin");
  await adminPage.waitForLoadState("networkidle");
  await adminPage.getByRole("tab", { name: /company approvals/i }).click();

  const companyPanel = adminPage
    .locator("div")
    .filter({ hasText: "PendingCo Labs (Demo)" })
    .first();
  await expect(companyPanel).toBeVisible({ timeout: 10_000 });

  const approvePromise = adminPage.waitForResponse(
    (resp) =>
      resp.url().includes("/companies/") &&
      resp.url().includes("/verification") &&
      resp.request().method() === "PATCH",
  );
  await companyPanel.getByRole("button", { name: /approve/i }).click();
  await approvePromise;
  await adminPage.waitForLoadState("networkidle");

  // Approval is confirmed by the successful PATCH above and the recruiter login below.

  // --- The recruiter can now log in ---
  const hrCtx = await browser.newContext();
  const hrPage = await hrCtx.newPage();
  await hrPage.goto("/login");
  await hrPage.waitForLoadState("networkidle");
  await hrPage.getByLabel("Email").fill("hr.pending@demo.edu");
  await hrPage.getByLabel("Password").fill(PW);
  await hrPage.getByRole("button", { name: "Sign in" }).click();
  await hrPage.waitForURL(/\/hr$/, { timeout: 15_000 });

  await hrCtx.close();

  // --- Cleanup: revert to rejected so the flow stays repeatable ---
  const adminCookies2 = await adminCtx.cookies();
  const csrf2 = adminCookies2.find((c) => c.name === "helix_csrf")?.value;
  const headers2 = csrf2 ? { "X-CSRF-Token": csrf2 } : {};
  const compRes2 = await adminPage.request.get(`${API}/admin/companies`, { headers: headers2 });
  const compBody2 = await compRes2.json();
  const companies2 = (compBody2?.companies ?? compBody2?.data?.companies ?? []) as Company[];
  const pendingCo2 = companies2.find((c) => c.name === "PendingCo Labs (Demo)");
  if (pendingCo2) {
    await adminPage.request.patch(`${API}/admin/companies/${pendingCo2.id}/verification`, {
      headers: headers2,
      data: { status: "rejected" },
    });
  }

  await adminCtx.close();
});
