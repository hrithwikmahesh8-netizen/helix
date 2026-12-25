import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import path from "node:path";

const API = "http://127.0.0.1:4000/api";
const PW = "Demo@12345";
// Anil has no seeded resume, and no other spec changes his role.
const STUDENT_EMAIL = "anil@demo.edu";
// Playwright runs from the repo root, where this sample file lives.
const SAMPLE = path.resolve("apps/api/samples/resumes/aarav_menon.docx");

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

test("cross-role: student uploads a DOCX resume in the browser and the API stores the analysis", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await login(page, STUDENT_EMAIL, /\/student$/);

  const countBeforeRes = await page.request.get(`${API}/resumes`, {
    headers: await authHeaders(ctx),
  });
  const countBefore = ((await countBeforeRes.json())?.data?.resumes ?? []).length;

  await page.goto("/student/resume");
  await page.waitForLoadState("networkidle");

  // Choose the real sample file through the hidden file input.
  const uploadPromise = page.waitForResponse(
    (resp) => new URL(resp.url()).pathname === "/api/resumes" && resp.request().method() === "POST",
  );
  await page.locator('input[type="file"]').setInputFiles(SAMPLE);
  const uploadRes = await uploadPromise;
  expect(uploadRes.status()).toBe(201);
  const uploadBody = await uploadRes.json();
  const resumeId = uploadBody?.data?.resume?.id ?? uploadBody?.resume?.id;
  expect(resumeId).toBeTruthy();

  // The UI shows the uploaded file and the analysis result.
  await expect(page.getByText(/aarav_menon\.docx/).first()).toBeVisible({ timeout: 15_000 });
  const headers = await authHeaders(ctx);
  const listRes = await page.request.get(`${API}/resumes`, { headers });
  const listBody = await listRes.json();
  const resumes = listBody?.data?.resumes ?? [];
  expect(resumes.length).toBe(countBefore + 1);
  const stored = resumes.find((r: { id: number }) => r.id === resumeId) as
    { id: number; status: string; atsScore: number } | undefined;
  if (!stored) throw new Error(`resume ${resumeId} missing from /resumes`);
  expect(stored.status).toBe("ok");
  expect(typeof stored.atsScore).toBe("number");

  // Cleanup: delete the uploaded resume so the spec stays repeatable.
  const delRes = await page.request.delete(`${API}/resumes/${resumeId}`, { headers });
  expect(delRes.ok()).toBeTruthy();

  await ctx.close();
});
