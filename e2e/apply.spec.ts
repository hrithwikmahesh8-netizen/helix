import { test, expect } from "@playwright/test";

test("student can apply to an open job", async ({ page }) => {
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email").fill("aarav@demo.edu");
  await page.getByLabel("Password").fill("Demo@12345");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/student$/, { timeout: 15_000 });

  await page.goto("/student/jobs");
  await page.waitForLoadState("networkidle");
  const cards = page.getByRole("button", { name: /match/i });
  await expect(cards.first()).toBeVisible({ timeout: 10_000 });

  // Pick the first card the student can still apply to (some jobs are already applied).
  const applyButton = page.getByRole("button", { name: /apply now/i });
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

  const confirm = page.getByRole("button", { name: /send application/i });
  await expect(confirm).toBeVisible({ timeout: 10_000 });
  const applyPromise = page.waitForResponse(
    (resp) => resp.url().includes("/applications") && resp.request().method() === "POST",
  );
  await confirm.click();
  const applyRes = await applyPromise;
  const createdId = (await applyRes.json())?.data?.applicationId;
  expect(createdId).toBeTruthy();

  await expect(page.getByText(/application sent/i)).toBeVisible({ timeout: 10_000 });

  // Clean up only the application created by this test so seeded data is kept.
  const cookies = await page.context().cookies();
  const csrf = cookies.find((c) => c.name === "helix_csrf")?.value;
  const headers = csrf ? { "X-CSRF-Token": csrf } : {};
  const delRes = await page.request.delete(`http://127.0.0.1:4000/api/applications/${createdId}`, {
    headers,
  });
  expect(delRes.ok()).toBeTruthy();
});
