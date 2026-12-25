import { test, expect, type BrowserContext, type Page } from "@playwright/test";

const API = "http://127.0.0.1:4000/api";
const PW = "Demo@12345";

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

test("API mode: student toggles a saved job", async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await login(page, "aarav@demo.edu", /\/student$/);
  const headers = await authHeaders(ctx);

  const beforeRes = await page.request.get(`${API}/jobs/saved`, { headers });
  const beforeIds = (await beforeRes.json())?.data?.jobIds ?? [];

  await page.goto("/student/jobs");
  await page.waitForLoadState("networkidle");

  const cards = page.getByRole("button", { name: /match/i });
  await expect(cards.first()).toBeVisible({ timeout: 15_000 });
  await cards.first().click();

  const saveBtn = page.getByRole("button", { name: /^(Save|Saved)$/ });
  await expect(saveBtn).toBeVisible({ timeout: 15_000 });
  const initialLabel = ((await saveBtn.textContent()) ?? "").trim();

  const isSaveCall = (resp: import("@playwright/test").Response) =>
    /\/jobs\/\d+\/save$/.test(new URL(resp.url()).pathname) &&
    ["POST", "DELETE"].includes(resp.request().method());

  const toggleOn = page.waitForResponse(isSaveCall);
  await saveBtn.click();
  expect((await toggleOn).ok()).toBeTruthy();
  await expect(saveBtn).not.toHaveText(initialLabel, { timeout: 10_000 });

  const toggleOff = page.waitForResponse(isSaveCall);
  await saveBtn.click();
  expect((await toggleOff).ok()).toBeTruthy();
  await expect(saveBtn).toHaveText(initialLabel, { timeout: 10_000 });

  const afterRes = await page.request.get(`${API}/jobs/saved`, { headers });
  const afterIds = (await afterRes.json())?.data?.jobIds ?? [];
  expect(afterIds).toEqual(beforeIds);

  await ctx.close();
});

test("API mode: student registers/unregisters a drive and marks its notification read", async ({
  browser,
}) => {
  test.setTimeout(60_000);
  const future = new Date();
  future.setDate(future.getDate() + 7);
  const futureDate = future.toISOString().slice(0, 10);
  const driveTitle = `E2E Store Action Drive ${Date.now()}`;

  // --- Placement creates a fresh drive via the UI ---
  const placementCtx = await browser.newContext();
  const placementPage = await placementCtx.newPage();
  await login(placementPage, "placement@demo.edu", /\/placement$/);
  await placementPage.goto("/placement");
  await placementPage.waitForLoadState("networkidle");

  const createPromise = placementPage.waitForResponse(
    (resp) => resp.url().includes("/placement/drives") && resp.request().method() === "POST",
  );
  await placementPage.getByRole("button", { name: /new drive/i }).click();
  await placementPage.getByLabel("Title").fill(driveTitle);
  await placementPage.getByLabel("Company").fill("Test Co");
  await placementPage.getByLabel("Date").fill(futureDate);
  await placementPage.getByLabel("Venue").fill("Hall B");
  await placementPage.getByRole("button", { name: "Create" }).click();
  const createRes = await createPromise;
  const createBody = await createRes.json();
  const driveId = createBody?.data?.id ?? createBody?.id;
  expect(driveId).toBeTruthy();
  await placementPage.waitForLoadState("networkidle");

  // --- Student registers for the drive ---
  const studentCtx = await browser.newContext();
  const studentPage = await studentCtx.newPage();
  await login(studentPage, "aarav@demo.edu", /\/student$/);

  await studentPage.goto("/student/events");
  await studentPage.waitForLoadState("networkidle");
  const driveCard = studentPage.locator("section").filter({ hasText: driveTitle }).first();
  await expect(driveCard).toBeVisible({ timeout: 15_000 });

  const registerPromise = studentPage.waitForResponse(
    (resp) => resp.url().includes("/register") && resp.request().method() === "POST",
  );
  await driveCard.getByRole("button", { name: "Register" }).click();
  expect((await registerPromise).ok()).toBeTruthy();
  await expect(driveCard.getByRole("button", { name: "Cancel registration" })).toBeVisible({
    timeout: 10_000,
  });

  // --- Student marks the new registration notification read ---
  await studentPage.goto("/notifications");
  await studentPage.waitForLoadState("networkidle");
  const notif = studentPage
    .locator("section")
    .filter({ hasText: driveTitle })
    .filter({ hasText: "Registered for drive" })
    .first();
  await expect(notif).toBeVisible({ timeout: 15_000 });

  const readPromise = studentPage.waitForResponse(
    (resp) =>
      /\/notifications\/\d+\/read$/.test(new URL(resp.url()).pathname) &&
      resp.request().method() === "PATCH",
  );
  await notif.getByRole("button", { name: "Mark read" }).click();
  expect((await readPromise).ok()).toBeTruthy();
  await expect(notif.getByRole("button", { name: "Mark read" })).toHaveCount(0, {
    timeout: 10_000,
  });

  // --- Student unregisters from the drive ---
  await studentPage.goto("/student/events");
  await studentPage.reload();
  await studentPage.waitForLoadState("networkidle");
  const driveCard2 = studentPage.locator("section").filter({ hasText: driveTitle }).first();
  await expect(driveCard2.getByRole("button", { name: "Cancel registration" })).toBeVisible({
    timeout: 15_000,
  });

  const unregisterPromise = studentPage.waitForResponse(
    (resp) => resp.url().includes("/register") && resp.request().method() === "DELETE",
  );
  await driveCard2.getByRole("button", { name: "Cancel registration" }).click();
  expect((await unregisterPromise).ok()).toBeTruthy();
  await expect(driveCard2.getByRole("button", { name: "Register" })).toBeVisible({
    timeout: 10_000,
  });

  // --- Cleanup: delete the drive and the announcement created with it ---
  const pHeaders = await authHeaders(placementCtx);
  const annRes = await placementPage.request.get(`${API}/announcements`, { headers: pHeaders });
  const anns = (await annRes.json())?.data?.announcements ?? [];
  for (const a of anns) {
    if (String(a.title).includes(driveTitle)) {
      await placementPage.request.delete(`${API}/announcements/${a.id}`, { headers: pHeaders });
    }
  }
  await placementPage.request.delete(`${API}/placement/drives/${driveId}`, { headers: pHeaders });

  await studentCtx.close();
  await placementCtx.close();
});
