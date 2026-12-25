// Measures page load and API latency for a local baseline.
// Needs the API on :4000 and the app on :8080, then run: npm run perf:baseline
import { chromium } from "@playwright/test";
import fs from "node:fs";

const API = "http://127.0.0.1:4000/api";
const BASE = "http://127.0.0.1:8080";
const OUT = "perf-baseline.json";
const ROUNDS = 3;

const pageRoutes = ["/student", "/student/jobs", "/student/resume", "/notifications"];
const apiRoutes = ["/health", "/jobs", "/applications/mine", "/notifications"];

/** @param {number[]} values */
const summary = (values) => ({
  avgMs: Math.round(values.reduce((sum, n) => sum + n, 0) / values.length),
  minMs: Math.min(...values),
  maxMs: Math.max(...values),
});

/** @param {() => Promise<unknown>} fn */
async function time(fn) {
  const start = performance.now();
  await fn();
  return Math.round(performance.now() - start);
}

const browser = await chromium.launch();
const context = await browser.newContext();
const page = await context.newPage();

// Log in once so the authenticated routes can be measured.
await page.goto(`${BASE}/login`);
await page.waitForLoadState("networkidle");
await page.getByLabel("Email").fill("aarav@demo.edu");
await page.getByLabel("Password").fill("Demo@12345");
await page.getByRole("button", { name: "Sign in" }).click();
await page.waitForURL(/\/student$/, { timeout: 15_000 });

const pageLoads = [];
for (const route of pageRoutes) {
  const runs = [];
  for (let i = 0; i < ROUNDS; i++) {
    runs.push(
      await time(async () => {
        await page.goto(`${BASE}${route}`);
        await page.waitForLoadState("networkidle");
      }),
    );
  }
  pageLoads.push({ route, ...summary(runs) });
}

const apiRequests = [];
for (const route of apiRoutes) {
  const runs = [];
  for (let i = 0; i < ROUNDS; i++) {
    runs.push(
      await time(async () => {
        const res = await context.request.get(`${API}${route}`);
        if (!res.ok()) throw new Error(`GET ${route} returned ${res.status()}`);
      }),
    );
  }
  apiRequests.push({ endpoint: `/api${route}`, ...summary(runs) });
}

await browser.close();

const baseline = {
  generatedAt: new Date().toISOString(),
  pageLoads,
  apiRequests,
};

fs.writeFileSync(OUT, JSON.stringify(baseline, null, 2) + "\n");

/** @param {string} name @param {{ avgMs: number }} s */
const row = (name, s) => `${name.padEnd(26)} ${String(s.avgMs).padStart(6)} ms`;
console.log("\nPage load (goto + network idle)");
for (const p of pageLoads) console.log(row(p.route, p));
console.log("\nAPI request (authenticated)");
for (const a of apiRequests) console.log(row(a.endpoint, a));
console.log(`\nSaved baseline to ${OUT}`);
