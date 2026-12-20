import { test, expect } from "@playwright/test";

test("student can log in and reaches the student dashboard", async ({ page }) => {
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email").fill("aarav@demo.edu");
  await page.getByLabel("Password").fill("Demo@12345");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/student$/, { timeout: 15_000 });
  await expect(page).toHaveURL(/\/student$/);
  await expect(page.getByText(/Good (morning|afternoon|evening)/i)).toBeVisible();
});

test("wrong credentials show an error", async ({ page }) => {
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email").fill("aarav@demo.edu");
  await page.getByLabel("Password").fill("wrong-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText(/invalid email or password/i)).toBeVisible({ timeout: 10_000 });
});
