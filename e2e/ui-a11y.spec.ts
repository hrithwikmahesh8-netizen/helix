import { test, expect, type Page } from "@playwright/test";

const PW = "Demo@12345";

type A11yIssue = { rule: string; detail: string };

/** Basic accessibility checks that do not need a third-party library. */
async function collectIssues(page: Page): Promise<A11yIssue[]> {
  return page.evaluate(() => {
    const issues: { rule: string; detail: string }[] = [];
    const text = (el: Element | null) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

    const accessibleName = (el: Element): string => {
      const aria = el.getAttribute("aria-label");
      if (aria && aria.trim()) return aria.trim();
      const by = el.getAttribute("aria-labelledby");
      if (by) {
        const t = by
          .split(/\s+/)
          .map((id) => text(document.getElementById(id)))
          .join(" ")
          .trim();
        if (t) return t;
      }
      const t = text(el);
      if (t) return t;
      // A wrapping <label> names labelable controls such as a Radix checkbox or switch.
      const wrap = el.closest("label");
      if (wrap && text(wrap)) return text(wrap);
      const title = el.getAttribute("title");
      if (title && title.trim()) return title.trim();
      const img = el.querySelector("img[alt]");
      if (img && (img.getAttribute("alt") ?? "").trim())
        return (img.getAttribute("alt") ?? "").trim();
      return "";
    };

    const labelFor = (el: Element): string => {
      const aria = el.getAttribute("aria-label");
      if (aria && aria.trim()) return aria.trim();
      const by = el.getAttribute("aria-labelledby");
      if (by) {
        const t = by
          .split(/\s+/)
          .map((id) => text(document.getElementById(id)))
          .join(" ")
          .trim();
        if (t) return t;
      }
      const id = el.getAttribute("id");
      if (id) {
        const lab = document.querySelector(`label[for="${CSS.escape(id)}"]`);
        if (lab && text(lab)) return text(lab);
      }
      const wrap = el.closest("label");
      if (wrap && text(wrap)) return text(wrap);
      return "";
    };

    if (!document.documentElement.getAttribute("lang")) {
      issues.push({ rule: "html-lang", detail: "<html> has no lang attribute" });
    }

    const h1s = document.querySelectorAll("h1");
    if (h1s.length !== 1) {
      issues.push({ rule: "single-h1", detail: `${h1s.length} <h1> elements on the page` });
    }

    const controls = document.querySelectorAll('button, a[href], [role="button"], [role="tab"]');
    controls.forEach((el) => {
      if (!accessibleName(el)) {
        issues.push({
          rule: "control-name",
          detail: `${el.tagName.toLowerCase()} has no accessible name: ${el.outerHTML.slice(0, 120)}`,
        });
      }
    });

    const fields = document.querySelectorAll("input, textarea, select");
    fields.forEach((el) => {
      const type = (el.getAttribute("type") ?? "text").toLowerCase();
      if (["hidden", "file", "checkbox", "radio"].includes(type)) return;
      if (!labelFor(el)) {
        issues.push({
          rule: "field-label",
          detail: `${el.tagName.toLowerCase()} has no label: ${el.outerHTML.slice(0, 120)}`,
        });
      }
    });

    document.querySelectorAll("img").forEach((img) => {
      if (!img.hasAttribute("alt")) {
        issues.push({
          rule: "img-alt",
          detail: `img has no alt attribute: ${img.outerHTML.slice(0, 120)}`,
        });
      }
    });

    const ids = new Map<string, number>();
    document.querySelectorAll("[id]").forEach((el) => {
      const id = el.getAttribute("id")!;
      ids.set(id, (ids.get(id) ?? 0) + 1);
    });
    ids.forEach((n, id) => {
      if (n > 1) issues.push({ rule: "unique-id", detail: `id "${id}" appears ${n} times` });
    });

    return issues;
  });
}

async function expectAccessible(page: Page, label: string) {
  const issues = await collectIssues(page);
  expect(issues, `${label}: ${JSON.stringify(issues, null, 2)}`).toEqual([]);
}

test("a11y: public pages have names, labels, alt text and headings", async ({ page }) => {
  for (const route of ["/", "/login", "/register", "/forgot-password", "/about"]) {
    await page.goto(route);
    await page.waitForLoadState("networkidle");
    await expectAccessible(page, route);
  }
});

test("a11y: student workspace pages pass the basics and the skip link comes first", async ({
  page,
}) => {
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email").fill("aarav@demo.edu");
  await page.getByLabel("Password").fill(PW);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/student$/, { timeout: 15_000 });

  for (const route of [
    "/student",
    "/student/resume",
    "/student/jobs",
    "/student/applications",
    "/notifications",
  ]) {
    await page.goto(route);
    await page.waitForLoadState("networkidle");
    await expectAccessible(page, route);
  }

  // Keyboard: the first Tab lands on the skip link.
  await page.goto("/student");
  await page.waitForLoadState("networkidle");
  await page.keyboard.press("Tab");
  const first = await page.evaluate(() => (document.activeElement?.textContent ?? "").trim());
  expect(first).toBe("Skip to content");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeVisible();
});
