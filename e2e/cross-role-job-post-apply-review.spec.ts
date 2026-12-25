import { test, expect } from "@playwright/test";

const API = "http://127.0.0.1:4000/api";
const PW = "Demo@12345";

test("cross-role: HR posts a vacancy, student applies, recruiter reviews", async ({ browser }) => {
  const jobTitle = `E2E Job ${Date.now()}`;
  const future = new Date();
  future.setDate(future.getDate() + 7);
  const deadline = future.toISOString().slice(0, 10);

  // --- HR posts a vacancy ---
  const hrCtx = await browser.newContext();
  const hrPage = await hrCtx.newPage();

  await hrPage.goto("/login");
  await hrPage.waitForLoadState("networkidle");
  await hrPage.getByLabel("Email").fill("hr.nova@demo.edu");
  await hrPage.getByLabel("Password").fill(PW);
  await hrPage.getByRole("button", { name: "Sign in" }).click();
  await hrPage.waitForURL(/\/hr$/, { timeout: 15_000 });

  await hrPage.goto("/hr");
  await hrPage.waitForLoadState("networkidle");

  await hrPage.getByRole("button", { name: /post vacancy/i }).click();
  const dialog = hrPage.getByRole("dialog");
  await expect(dialog).toBeVisible({ timeout: 10_000 });
  await dialog.getByLabel("Title").fill(jobTitle);
  await dialog.getByLabel("Location").fill("Remote");
  await dialog.getByLabel("Required skills (comma separated)").fill("React, JavaScript");
  await dialog
    .getByLabel("Description")
    .fill("E2E cross-role test vacancy for apply and review flow.");
  await dialog.getByLabel("Openings").fill("1");
  await dialog.getByLabel("Deadline").fill(deadline);
  await dialog.getByLabel("Eligible batches").fill("2026");

  const postPromise = hrPage.waitForResponse(
    (resp) => resp.url().includes("/jobs") && resp.request().method() === "POST",
  );
  await dialog.getByRole("button", { name: "Post vacancy" }).click();
  const postRes = await postPromise;
  const postBody = await postRes.json();
  const jobId = postBody.data?.job?.id;
  expect(jobId).toBeTruthy();
  await hrPage.waitForLoadState("networkidle");

  // --- Student applies to the new vacancy ---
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

  await studentPage.getByLabel("Search jobs").fill(jobTitle);
  const jobButton = studentPage.getByRole("button", { name: new RegExp(jobTitle) });
  await expect(jobButton).toBeVisible({ timeout: 15_000 });
  await jobButton.click();

  const applyButton = studentPage.getByRole("button", { name: /apply now/i });
  await expect(applyButton).toBeVisible({ timeout: 15_000 });
  await applyButton.click();

  const applyPromise = studentPage.waitForResponse(
    (resp) => resp.url().includes("/applications") && resp.request().method() === "POST",
  );
  const confirm = studentPage.getByRole("button", { name: /send application/i });
  await expect(confirm).toBeVisible({ timeout: 10_000 });
  await confirm.click();
  const applyRes = await applyPromise;
  const applyBody = await applyRes.json();
  const applicationId = applyBody.data?.applicationId;
  expect(applicationId).toBeTruthy();
  await studentPage.waitForLoadState("networkidle");

  // --- Recruiter reviews the applicant ---
  await hrPage.goto("/hr");
  await hrPage.waitForLoadState("networkidle");
  await hrPage.getByRole("tab", { name: /ai-ranked applicants/i }).click();
  await hrPage.waitForLoadState("networkidle");

  // Select the posted vacancy in the applicant view.
  const vacancySelect = hrPage.getByRole("combobox").first();
  await vacancySelect.click();
  await hrPage.getByRole("option", { name: new RegExp(jobTitle) }).click();

  await expect(hrPage.getByText("Aarav Menon").first()).toBeVisible({ timeout: 15_000 });

  // --- Cleanup: withdraw application, then delete the job ---
  const studentCookies = await studentCtx.cookies();
  const studentCsrf = studentCookies.find((c) => c.name === "helix_csrf")?.value;
  const studentHeaders = studentCsrf ? { "X-CSRF-Token": studentCsrf } : {};
  if (applicationId) {
    await studentPage.request.delete(`${API}/applications/${applicationId}`, {
      headers: studentHeaders,
    });
  }

  const hrCookies = await hrCtx.cookies();
  const hrCsrf = hrCookies.find((c) => c.name === "helix_csrf")?.value;
  const hrHeaders = hrCsrf ? { "X-CSRF-Token": hrCsrf } : {};
  if (jobId) {
    await hrPage.request.delete(`${API}/jobs/${jobId}`, { headers: hrHeaders });
  }

  await studentCtx.close();
  await hrCtx.close();
});
