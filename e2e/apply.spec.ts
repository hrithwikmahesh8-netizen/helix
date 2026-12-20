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
  await cards.first().click();

  const applyButton = page.getByRole("button", { name: /apply now/i });
  await expect(applyButton).toBeVisible({ timeout: 15_000 });
  await applyButton.click();

  const confirm = page.getByRole("button", { name: /send application/i });
  await expect(confirm).toBeVisible({ timeout: 10_000 });
  await confirm.click();

  await expect(page.getByText(/application sent/i)).toBeVisible({ timeout: 10_000 });

  // Clean up the application created by this test so it stays idempotent.
  const cookies = await page.context().cookies();
  const csrf = cookies.find((c) => c.name === "helix_csrf")?.value;
  const headers = csrf ? { "X-CSRF-Token": csrf } : {};
  const mine = await page.request.get("http://127.0.0.1:4000/api/applications/mine", { headers });
  const body = await mine.json();
  const apps = body?.data?.applications ?? [];
  for (const app of apps) {
    await page.request.delete(`http://127.0.0.1:4000/api/applications/${app.id}`, { headers });
  }
});
