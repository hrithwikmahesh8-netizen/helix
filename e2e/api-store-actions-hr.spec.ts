import { test, expect, type BrowserContext, type Page } from "@playwright/test";

const API = "http://127.0.0.1:4000/api";
const PW = "Demo@12345";
const HR_EMAIL = "hr.nova@demo.edu";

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

test("API mode: HR closes/reopens a job, shortlists a candidate, and the student withdraws", async ({
  browser,
}) => {
  const future = new Date();
  future.setDate(future.getDate() + 7);
  const deadline = future.toISOString().slice(0, 10);
  const jobTitle = `E2E Store Action Job ${Date.now()}`;

  // --- HR signs in and creates a fresh vacancy via the API ---
  const hrCtx = await browser.newContext();
  const hrPage = await hrCtx.newPage();
  await login(hrPage, HR_EMAIL, /\/hr$/);
  const hrHeaders = await authHeaders(hrCtx);

  const createRes = await hrPage.request.post(`${API}/jobs`, {
    headers: hrHeaders,
    data: {
      title: jobTitle,
      description: "E2E created vacancy to exercise store actions.",
      deadline,
      requiredSkills: ["React"],
    },
  });
  expect(createRes.ok()).toBeTruthy();
  const jobId = (await createRes.json())?.data?.job?.id;
  expect(jobId).toBeTruthy();

  // --- HR closes and reopens the vacancy from the dashboard ---
  await hrPage.goto("/hr");
  await hrPage.reload();
  await hrPage.waitForLoadState("networkidle");

  const isCall = (resp: import("@playwright/test").Response, action: "close" | "reopen") =>
    new URL(resp.url()).pathname === `/api/jobs/${jobId}/${action}` &&
    resp.request().method() === "POST";

  const jobPanel = hrPage.locator("section").filter({ hasText: jobTitle }).first();
  await expect(jobPanel).toBeVisible({ timeout: 15_000 });

  const closePromise = hrPage.waitForResponse((r) => isCall(r, "close"));
  await jobPanel.getByRole("button", { name: "Close" }).click();
  expect((await closePromise).ok()).toBeTruthy();
  await expect(jobPanel.getByRole("button", { name: "Reopen" })).toBeVisible({ timeout: 10_000 });

  const reopenPromise = hrPage.waitForResponse((r) => isCall(r, "reopen"));
  await jobPanel.getByRole("button", { name: "Reopen" }).click();
  expect((await reopenPromise).ok()).toBeTruthy();
  await expect(jobPanel.getByRole("button", { name: "Close" })).toBeVisible({ timeout: 10_000 });

  // --- Student applies to the fresh vacancy via the API ---
  const studentCtx = await browser.newContext();
  const studentPage = await studentCtx.newPage();
  await login(studentPage, "aarav@demo.edu", /\/student$/);
  const studentHeaders = await authHeaders(studentCtx);

  const applyRes = await studentPage.request.post(`${API}/applications`, {
    headers: studentHeaders,
    data: { jobId },
  });
  expect(applyRes.ok()).toBeTruthy();

  // --- HR shortlists the applicant ---
  await hrPage.reload();
  await hrPage.waitForLoadState("networkidle");
  await hrPage.getByRole("tab", { name: /applicants/i }).click();
  await hrPage.getByRole("combobox").first().click();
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
  expect((await statusPromise).ok()).toBeTruthy();
  await hrPage.waitForLoadState("networkidle");

  // --- Student signs in again, sees the new status and withdraws the application ---
  await login(studentPage, "aarav@demo.edu", /\/student$/);
  await studentPage.goto("/student/applications");
  await studentPage.waitForLoadState("networkidle");

  const appRow = studentPage.locator("li").filter({ hasText: jobTitle }).first();
  await expect(appRow).toBeVisible({ timeout: 15_000 });
  await expect(appRow.getByText(/shortlisted/i)).toBeVisible({ timeout: 10_000 });

  const withdrawPromise = studentPage.waitForResponse(
    (resp) =>
      resp.url().includes("/applications/") && resp.request().method() === "DELETE",
  );
  await appRow.getByRole("button", { name: "Withdraw" }).click();
  await studentPage.getByRole("alertdialog").getByRole("button", { name: "Withdraw" }).click();
  expect((await withdrawPromise).ok()).toBeTruthy();
  await expect(studentPage.locator("li").filter({ hasText: jobTitle })).toHaveCount(0, {
    timeout: 10_000,
  });

  // --- Cleanup: delete the job (now has no applications) ---
  await hrPage.request.delete(`${API}/jobs/${jobId}`, { headers: hrHeaders });

  await studentCtx.close();
  await hrCtx.close();
});
