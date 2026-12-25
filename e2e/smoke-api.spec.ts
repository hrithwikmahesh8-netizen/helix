import { test, expect } from "@playwright/test";

const routesByRole: Record<string, string[]> = {
  student: [
    "/student",
    "/student/jobs",
    "/student/applications",
    "/student/tests",
    "/student/events",
    "/student/resume",
    "/profile",
    "/announcements",
    "/notifications",
  ],
  hr: ["/hr", "/profile", "/announcements", "/notifications"],
  placement: ["/placement", "/announcements", "/notifications"],
  admin: ["/admin", "/announcements", "/notifications"],
};

for (const [role, email] of [
  ["student", "aarav@demo.edu"],
  ["hr", "hr.nova@demo.edu"],
  ["placement", "placement@demo.edu"],
  ["admin", "admin@demo.edu"],
] as const) {
  test(`smoke: ${role} routes render in API mode`, async ({ page }) => {
    await page.goto("/login");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("Demo@12345");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(
      new RegExp(
        `/${role === "hr" ? "hr" : role === "placement" ? "placement" : role === "admin" ? "admin" : "student"}$`,
      ),
      {
        timeout: 15_000,
      },
    );
    for (const path of routesByRole[role] ?? []) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      // No error boundary / crash text
      await expect(page.getByText(/something went wrong|error boundary/i)).toHaveCount(0);
      // Page rendered some content
      const body = await page.textContent("body");
      expect((body ?? "").length).toBeGreaterThan(100);
    }
  });
}
