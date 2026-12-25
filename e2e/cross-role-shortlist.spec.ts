import { test, expect } from "@playwright/test";

const API = "http://127.0.0.1:4000/api";
const PW = "Demo@12345";

const HR_BY_COMPANY: Record<string, string> = {
  "Nova Systems (Demo)": "hr.nova@demo.edu",
  "Orbit Analytics (Demo)": "hr.orbit@demo.edu",
  "Zenith Robotics (Demo)": "hr.zenith@demo.edu",
};

test("cross-role: HR shortlists an applicant and the student sees the updated status", async ({
  browser,
}) => {
  // --- Student applies to the first open job ---
  const studentCtx = await browser.newContext();
  const studentPage = await studentCtx.newPage();

  await studentPage.goto("/login");
  await studentPage.waitForLoadState("networkidle");
  await studentPage.getByLabel("Email").fill("aarav@demo.edu");
  await studentPage.getByLabel("Password").fill(PW);
  await studentPage.getByRole("button", { name: "Sign in" }).click();
  await studentPage.waitForURL(/\/student$/, { timeout: 15_000 });

  await studentPage.goto("/student/jobs");
  await studentPage.waitForLoadState("networkidle");
  const cards = studentPage.getByRole("button", { name: /match/i });
  await expect(cards.first()).toBeVisible({ timeout: 10_000 });

  // Pick the first card the student can apply to (seeded data has applied jobs).
  const applyButton = studentPage.getByRole("button", { name: /apply now/i });
  let picked = false;
  for (let i = 0; i < (await cards.count()); i++) {
    await cards.nth(i).click();
    picked = await applyButton
      .waitFor({ state: "visible", timeout: 1_500 })
      .then(() => true)
      .catch(() => false);
    if (picked) break;
  }
  expect(picked, "no open job that the student can apply to").toBeTruthy();
  await applyButton.click();

  const confirm = studentPage.getByRole("button", { name: /send application/i });
  await expect(confirm).toBeVisible({ timeout: 10_000 });
  const applyPromise = studentPage.waitForResponse(
    (resp) => resp.url().includes("/applications") && resp.request().method() === "POST",
  );
  await confirm.click();
  const applyRes = await applyPromise;
  const createdId = (await applyRes.json())?.data?.applicationId;
  expect(createdId).toBeTruthy();
  await expect(studentPage.getByText(/application sent/i)).toBeVisible({ timeout: 10_000 });
  await studentPage.waitForLoadState("networkidle");

  const studentCookies = await studentCtx.cookies();
  const studentCsrf = studentCookies.find((c) => c.name === "helix_csrf")?.value;
  const studentHeaders = studentCsrf ? { "X-CSRF-Token": studentCsrf } : {};
  const mineRes = await studentPage.request.get(`${API}/applications/mine`, {
    headers: studentHeaders,
  });
  const mineBody = await mineRes.json();
  const apps = mineBody?.data?.applications ?? [];
  const application = apps.find((a: { id: number }) => a.id === createdId);
  expect(application, `application ${createdId} not found in /applications/mine`).toBeTruthy();
  const applicationId = application.id;
  const jobId = application.jobId;

  const jobRes = await studentPage.request.get(`${API}/jobs/${jobId}`, {
    headers: studentHeaders,
  });
  const jobBody = await jobRes.json();
  const companyName = jobBody?.data?.job?.companyName as string;
  const jobTitle = jobBody?.data?.job?.title as string;
  const hrEmail = HR_BY_COMPANY[companyName];
  if (!hrEmail) throw new Error(`no HR mapped for company ${companyName}`);

  // --- HR shortlists the applicant ---
  const hrCtx = await browser.newContext();
  const hrPage = await hrCtx.newPage();
  await hrPage.goto("/login");
  await hrPage.waitForLoadState("networkidle");
  await hrPage.getByLabel("Email").fill(hrEmail);
  await hrPage.getByLabel("Password").fill(PW);
  await hrPage.getByRole("button", { name: "Sign in" }).click();
  await hrPage.waitForURL(/\/hr$/, { timeout: 15_000 });

  await hrPage.goto("/hr");
  await hrPage.waitForLoadState("networkidle");
  await hrPage.getByRole("tab", { name: /applicants/i }).click();

  const vacancySelect = hrPage.getByRole("combobox").first();
  await vacancySelect.click();
  await hrPage.getByRole("option", { name: new RegExp(jobTitle) }).click();

  await expect(hrPage.getByText("Aarav Menon")).toBeVisible({ timeout: 15_000 });

  const row = hrPage.locator("li").filter({ hasText: "Aarav Menon" });
  const statusPromise = hrPage.waitForResponse(
    (resp) =>
      resp.url().includes("/applications/") &&
      resp.url().includes("/status") &&
      resp.request().method() === "PATCH",
  );
  await row.getByRole("button", { name: /actions/i }).click();
  await hrPage.getByRole("menuitem", { name: /move to shortlisted/i }).click();
  await statusPromise;
  await hrPage.waitForLoadState("networkidle");

  await hrCtx.close();

  // --- Student sees the updated status ---
  await studentPage.goto("/login");
  await studentPage.waitForLoadState("networkidle");
  await studentPage.getByLabel("Email").fill("aarav@demo.edu");
  await studentPage.getByLabel("Password").fill(PW);
  await studentPage.getByRole("button", { name: "Sign in" }).click();
  await studentPage.waitForURL(/\/student$/, { timeout: 15_000 });

  await studentPage.goto("/student/applications");
  await studentPage.waitForLoadState("networkidle");
  const appRow = studentPage.locator("li").filter({ hasText: jobTitle });
  await expect(appRow.getByText(/shortlisted/i)).toBeVisible({ timeout: 15_000 });

  // --- The status change also produces a notification for the student ---
  await studentPage.goto("/notifications");
  await studentPage.waitForLoadState("networkidle");
  await expect(studentPage.getByText(/application shortlisted/i).first()).toBeVisible({
    timeout: 15_000,
  });
  await expect(studentPage.getByText(new RegExp(jobTitle)).first()).toBeVisible({
    timeout: 15_000,
  });

  // --- Cleanup so the spec stays idempotent ---
  const cookies2 = await studentCtx.cookies();
  const csrf2 = cookies2.find((c) => c.name === "helix_csrf")?.value;
  const headers2 = csrf2 ? { "X-CSRF-Token": csrf2 } : {};
  await studentPage.request.delete(`${API}/applications/${applicationId}`, {
    headers: headers2,
  });

  await studentCtx.close();
});
