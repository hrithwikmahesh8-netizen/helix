import { test, expect } from "@playwright/test";

const API = "http://127.0.0.1:4000/api";
const PW = "Demo@12345";

test("cross-role: placement marks attendance for a registered student", async ({ browser }) => {
  const today = new Date().toISOString().slice(0, 10);
  const future = new Date();
  future.setDate(future.getDate() + 7);
  const futureDate = future.toISOString().slice(0, 10);
  const driveTitle = `E2E Attendance Drive ${Date.now()}`;

  // --- Placement creates a drive dated one week ahead (so students can register) ---
  const placementCtx = await browser.newContext();
  const placementPage = await placementCtx.newPage();

  await placementPage.goto("/login");
  await placementPage.waitForLoadState("networkidle");
  await placementPage.getByLabel("Email").fill("placement@demo.edu");
  await placementPage.getByLabel("Password").fill(PW);
  await placementPage.getByRole("button", { name: "Sign in" }).click();
  await placementPage.waitForURL(/\/placement$/, { timeout: 15_000 });

  await placementPage.goto("/placement");
  await placementPage.waitForLoadState("networkidle");

  const createPromise = placementPage.waitForResponse(
    (resp) => resp.url().includes("/placement/drives") && resp.request().method() === "POST",
  );
  await placementPage.getByRole("button", { name: /new drive/i }).click();
  await placementPage.getByLabel("Title").fill(driveTitle);
  await placementPage.getByLabel("Company").fill("Test Co");
  await placementPage.getByLabel("Date").fill(futureDate);
  await placementPage.getByLabel("Venue").fill("Hall A");
  await placementPage.getByRole("button", { name: "Create" }).click();
  const createRes = await createPromise;
  const createBody = await createRes.json();
  const driveId = createBody?.id ?? createBody?.data?.id;
  await placementPage.waitForLoadState("networkidle");

  // --- Student registers for the drive ---
  const studentCtx = await browser.newContext();
  const studentPage = await studentCtx.newPage();

  await studentPage.goto("/login");
  await studentPage.waitForLoadState("networkidle");
  await studentPage.getByLabel("Email").fill("aarav@demo.edu");
  await studentPage.getByLabel("Password").fill(PW);
  await studentPage.getByRole("button", { name: "Sign in" }).click();
  await studentPage.waitForURL(/\/student$/, { timeout: 15_000 });

  await studentPage.goto("/student/events");
  await studentPage.waitForLoadState("networkidle");

  const driveCard = studentPage.locator("section").filter({ hasText: driveTitle }).first();
  await expect(driveCard).toBeVisible({ timeout: 15_000 });
  const registerPromise = studentPage.waitForResponse(
    (resp) =>
      resp.url().includes("/placement/drives/") &&
      resp.url().includes("/register") &&
      resp.request().method() === "POST",
  );
  await driveCard.getByRole("button", { name: "Register" }).click();
  await registerPromise;
  await studentPage.waitForLoadState("networkidle");

  await studentCtx.close();

  // --- Move the drive to today via the API so attendance can be marked ---
  const placementCookies = await placementCtx.cookies();
  const csrf = placementCookies.find((c) => c.name === "helix_csrf")?.value;
  const headers = csrf ? { "X-CSRF-Token": csrf } : {};
  if (driveId) {
    await placementPage.request.put(`${API}/placement/drives/${driveId}`, {
      headers,
      data: {
        title: driveTitle,
        description: "Details to follow.",
        venue: "Hall A",
        date: new Date(`${today}T09:00:00`).toISOString(),
        minCgpa: null,
        eligibleDepartments: [],
        eligibleYears: [],
      },
    });
  }

  // --- Placement marks attendance ---
  await placementPage.reload();
  await placementPage.waitForLoadState("networkidle");

  const placementDrivePanel = placementPage
    .locator("section")
    .filter({ hasText: driveTitle })
    .first();
  await expect(placementDrivePanel).toBeVisible({ timeout: 15_000 });

  const attendancePromise = placementPage.waitForResponse(
    (resp) => resp.url().includes("/registrations/") && resp.request().method() === "PATCH",
  );
  const checkbox = placementDrivePanel.locator("input[type='checkbox']").first();
  await expect(checkbox).toBeVisible({ timeout: 15_000 });
  await checkbox.check();
  await attendancePromise;
  await placementPage.waitForLoadState("networkidle");

  await expect(checkbox).toBeChecked({ timeout: 15_000 });

  // --- Cleanup: delete the drive ---
  if (driveId) {
    await placementPage.request.delete(`${API}/placement/drives/${driveId}`, { headers });
  }

  await placementCtx.close();
});
