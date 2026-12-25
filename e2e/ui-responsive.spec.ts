import { test, expect, type Page } from "@playwright/test";

const PW = "Demo@12345";
const MOBILE = { width: 390, height: 844 };

async function overflowPx(page: Page): Promise<number> {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
}

async function expectNoOverflow(page: Page, label: string) {
  const over = await overflowPx(page);
  expect(over, `${label} overflows horizontally by ${over}px`).toBeLessThanOrEqual(1);
}

test.describe("mobile viewport (390x844)", () => {
  test.use({ viewport: MOBILE });

  test("public pages fit the screen and the main action is visible", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await expectNoOverflow(page, "/");
    await expect(page.getByRole("link", { name: "Get started" })).toBeVisible();

    await page.goto("/login");
    await page.waitForLoadState("networkidle");
    await expectNoOverflow(page, "/login");
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  });

  test("student workspace fits the screen and the mobile menu navigates", async ({ page }) => {
    await page.goto("/login");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Email").fill("aarav@demo.edu");
    await page.getByLabel("Password").fill(PW);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/student$/, { timeout: 15_000 });
    await page.waitForLoadState("networkidle");

    await expectNoOverflow(page, "/student");

    const openMenu = page.getByRole("button", { name: "Open menu" });
    await expect(openMenu).toBeVisible();
    await openMenu.click();
    const menu = page.getByRole("dialog", { name: "Main menu" });
    await expect(menu).toBeVisible({ timeout: 10_000 });

    await menu.getByRole("link", { name: "Discover jobs" }).click();
    await page.waitForURL(/\/student\/jobs$/, { timeout: 15_000 });
    await page.waitForLoadState("networkidle");
    await expectNoOverflow(page, "/student/jobs");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
});
