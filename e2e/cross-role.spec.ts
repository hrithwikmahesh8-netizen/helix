import { test, expect } from "@playwright/test";

const HR_BY_COMPANY: Record<string, string> = {
  "Nova Systems (Demo)": "hr.nova@demo.edu",
  "Orbit Analytics (Demo)": "hr.orbit@demo.edu",
  "Zenith Robotics (Demo)": "hr.zenith@demo.edu",
};

test("cross-role: student applies and the owning HR sees the applicant", async ({ browser }) => {
  // --- Student applies to the first open job ---
  const studentCtx = await browser.newContext();
  const studentPage = await studentCtx.newPage();

  await studentPage.goto("/login");
  await studentPage.waitForLoadState("networkidle");
  await studentPage.getByLabel("Email").fill("aarav@demo.edu");
  await studentPage.getByLabel("Password").fill("Demo@12345");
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

  // Find the application that was just created, and its job and company.
  const studentCookies = await studentCtx.cookies();
  const studentCsrf = studentCookies.find((c) => c.name === "helix_csrf")?.value;
  const studentHeaders = studentCsrf ? { "X-CSRF-Token": studentCsrf } : {};
  const mineRes = await studentPage.request.get("http://127.0.0.1:4000/api/applications/mine", {
    headers: studentHeaders,
  });
  const mineBody = await mineRes.json();
  const apps = mineBody?.data?.applications ?? [];
  const application = apps.find((a: { id: number }) => a.id === createdId);
  expect(application, `application ${createdId} not found in /applications/mine`).toBeTruthy();
  const applicationId = application.id;
  const jobId = application.jobId;

  const jobRes = await studentPage.request.get(`http://127.0.0.1:4000/api/jobs/${jobId}`, {
    headers: studentHeaders,
  });
  const jobBody = await jobRes.json();
  const companyName = jobBody?.data?.job?.companyName as string;
  const jobTitle = jobBody?.data?.job?.title as string;
  const hrEmail = HR_BY_COMPANY[companyName];
  if (!hrEmail) throw new Error(`no HR mapped for company ${companyName}`);

  // --- HR (owner of that company) sees the applicant ---
  const hrCtx = await browser.newContext();
  const hrPage = await hrCtx.newPage();
  await hrPage.goto("/login");
  await hrPage.waitForLoadState("networkidle");
  await hrPage.getByLabel("Email").fill(hrEmail);
  await hrPage.getByLabel("Password").fill("Demo@12345");
  await hrPage.getByRole("button", { name: "Sign in" }).click();
  await hrPage.waitForURL(/\/hr$/, { timeout: 15_000 });

  await hrPage.goto("/hr");
  await hrPage.waitForLoadState("networkidle");
  await hrPage.getByRole("tab", { name: /applicants/i }).click();

  // Select the vacancy the student applied to.
  const vacancySelect = hrPage.getByRole("combobox").first();
  await vacancySelect.click();
  await hrPage.getByRole("option", { name: new RegExp(jobTitle) }).click();

  await expect(hrPage.getByText("Aarav Menon")).toBeVisible({ timeout: 15_000 });

  // --- Cleanup so the spec stays idempotent ---
  await studentPage.request.delete(`http://127.0.0.1:4000/api/applications/${applicationId}`, {
    headers: studentHeaders,
  });

  await studentCtx.close();
  await hrCtx.close();
});
