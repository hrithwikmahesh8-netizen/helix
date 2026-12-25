import { test, expect } from "@playwright/test";

const API = "http://127.0.0.1:4000/api";
const PW = "Demo@12345";

// Use a student/company pair with no seeded placement result, so the test
// creates and then removes its own row without touching seeded data.
const STUDENT_EMAIL = "rohan@demo.edu";
const COMPANY_NAME = "Zenith Robotics (Demo)";
const RESULT_VALUE = "offered";
const PACKAGE_LPA = 12.5;

type Student = { id: number; email: string };
type Company = { id: number; name: string };
type PlacementResult = {
  id: number;
  studentId: number;
  companyId: number;
  result: string;
  packageLpa: number;
};

test("cross-role: placement records a result and the student is notified", async ({ browser }) => {
  // --- Placement logs in ---
  const placementCtx = await browser.newContext();
  const placementPage = await placementCtx.newPage();

  await placementPage.goto("/login");
  await placementPage.waitForLoadState("networkidle");
  await placementPage.getByLabel("Email").fill("placement@demo.edu");
  await placementPage.getByLabel("Password").fill(PW);
  await placementPage.getByRole("button", { name: "Sign in" }).click();
  await placementPage.waitForURL(/\/placement$/, { timeout: 15_000 });

  const placementCookies = await placementCtx.cookies();
  const csrf = placementCookies.find((c) => c.name === "helix_csrf")?.value;
  const headers = csrf ? { "X-CSRF-Token": csrf } : {};

  // Resolve the student and an approved company by name.
  const studentsRes = await placementPage.request.get(`${API}/placement/students`, { headers });
  const studentsBody = await studentsRes.json();
  const students = (studentsBody.data?.students ?? []) as Student[];
  const student = students.find((s) => s.email === STUDENT_EMAIL);
  if (!student) throw new Error(`student ${STUDENT_EMAIL} not found`);

  const companiesRes = await placementPage.request.get(`${API}/placement/companies`, { headers });
  const companiesBody = await companiesRes.json();
  const companies = (companiesBody.data?.companies ?? []) as Company[];
  const company = companies.find((c) => c.name === COMPANY_NAME);
  if (!company) throw new Error(`company ${COMPANY_NAME} not found`);

  // Pre-cleanup: remove any leftover result for this student/company pair.
  const preResultsRes = await placementPage.request.get(`${API}/placement/results`, { headers });
  const preResultsBody = await preResultsRes.json();
  const preResults = (preResultsBody.data?.results ?? []) as PlacementResult[];
  for (const r of preResults) {
    if (r.studentId === student.id && r.companyId === company.id) {
      await placementPage.request.delete(`${API}/placement/results/${r.id}`, { headers });
    }
  }

  // --- Placement records the result via the API ---
  const recordRes = await placementPage.request.post(`${API}/placement/results`, {
    headers,
    data: {
      studentId: student.id,
      companyId: company.id,
      result: RESULT_VALUE,
      packageLpa: PACKAGE_LPA,
    },
  });
  expect(recordRes.ok()).toBeTruthy();
  const recordBody = await recordRes.json();
  expect(recordBody.data?.message).toMatch(/recorded/i);

  // --- Verify the result shows up in the placement results list ---
  const afterResultsRes = await placementPage.request.get(`${API}/placement/results`, { headers });
  const afterResultsBody = await afterResultsRes.json();
  const afterResults = (afterResultsBody.data?.results ?? []) as PlacementResult[];
  const recorded = afterResults.find(
    (r) => r.studentId === student.id && r.companyId === company.id,
  );
  if (!recorded) throw new Error("recorded result not found in /placement/results");
  expect(recorded.result).toBe(RESULT_VALUE);
  expect(Number(recorded.packageLpa)).toBe(PACKAGE_LPA);

  // --- Student logs in and sees the placement notification ---
  const studentCtx = await browser.newContext();
  const studentPage = await studentCtx.newPage();

  await studentPage.goto("/login");
  await studentPage.waitForLoadState("networkidle");
  await studentPage.getByLabel("Email").fill(STUDENT_EMAIL);
  await studentPage.getByLabel("Password").fill(PW);
  await studentPage.getByRole("button", { name: "Sign in" }).click();
  await studentPage.waitForURL(/\/student$/, { timeout: 15_000 });

  await studentPage.goto("/notifications");
  await studentPage.waitForLoadState("networkidle");
  await expect(studentPage.getByText(/placement update/i).first()).toBeVisible({ timeout: 15_000 });
  await expect(studentPage.getByText(/offered/i).first()).toBeVisible({ timeout: 15_000 });

  await studentCtx.close();

  // --- Cleanup: delete the created result ---
  const finalResultsRes = await placementPage.request.get(`${API}/placement/results`, { headers });
  const finalResultsBody = await finalResultsRes.json();
  const finalResults = (finalResultsBody.data?.results ?? []) as PlacementResult[];
  for (const r of finalResults) {
    if (r.studentId === student.id && r.companyId === company.id) {
      await placementPage.request.delete(`${API}/placement/results/${r.id}`, { headers });
    }
  }

  await placementCtx.close();
});
