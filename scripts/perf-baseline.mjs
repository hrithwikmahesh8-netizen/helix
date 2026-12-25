// Measures a small performance baseline for the main pages and API routes.
// Usage: node scripts/perf-baseline.mjs [output.json]   (needs the API on :4000 and the app on :8080)
import { chromium } from "@playwright/test";
import fs from "node:fs";

const API = process.env.PERF_API_URL || "http://127.0.0.1:4000/api";
const BASE = process.env.PERF_BASE_URL || "http://127.0.0.1:8080";
const OUT = process.argv[2] || "perf-baseline.json";
const ROUNDS = Number(process.env.PERF_ROUNDS || 3);
const EMAIL = process.env.PERF_EMAIL || "aarav@demo.edu";
const PASSWORD = process.env.PERF_PASSWORD || "Demo@12345";

const avg = (a) => Math.round(a.reduce((s, n) => s + n, 0) / a.length);
const summary = (ms) => ({
  avgMs: avg(ms),
  minMs: Math.min(...ms),
  maxMs: Math.max(...ms),
  runsMs: ms,
});

async function time(fn) {
  const t0 = performance.now();
  await fn();
  return Math.round(performance.now() - t0);
}

const browser = await chromium.launch();
const context = await browser.newContext();
const page = await context.newPage();

// Log in once so the authenticated routes can be measured.
await page.goto(`${BASE}/login`);
await page.waitForLoadState("networkidle");
await page.getByLabel("Email").fill(EMAIL);
await page.getByLabel("Password").fill(PASSWORD);
await page.getByRole("button", { name: "Sign in" }).click();
await page.waitForURL(/\/student$/, { timeout: 15_000 });

const pages = [];
for (const route of ["/student", "/student/jobs", "/student/resume", "/notifications"]) {
  const runs = [];
  for (let i = 0; i < ROUNDS; i++) {
    runs.push(
      await time(async () => {
        await page.goto(`${BASE}${route}`);
        await page.waitForLoadState("networkidle");
      }),
    );
  }
  pages.push({ route, ...summary(runs) });
}

const api = [];
for (const endpoint of ["/health", "/jobs", "/applications/mine", "/notifications"]) {
  const runs = [];
  for (let i = 0; i < ROUNDS; i++) {
    runs.push(
      await time(async () => {
        const res = await context.request.get(`${API}${endpoint}`);
        if (!res.ok()) throw new Error(`GET ${endpoint} returned ${res.status()}`);
      }),
    );
  }
  api.push({ endpoint: `/api${endpoint}`, ...summary(runs) });
}

await browser.close();

const baseline = {
  generatedAt: new Date().toISOString(),
  baseUrl: BASE,
  apiUrl: API,
  rounds: ROUNDS,
  pageLoads: pages,
  apiRequests: api,
};

fs.writeFileSync(OUT, JSON.stringify(baseline, null, 2) + "\n");

const row = (name, s) =>
  `${name.padEnd(26)} ${String(s.avgMs).padStart(6)} ms  (min ${s.minMs}, max ${s.maxMs})`;
console.log("\nPage load (goto + network idle)");
for (const p of pages) console.log(row(p.route, p));
console.log("\nAPI request (authenticated)");
for (const a of api) console.log(row(a.endpoint, a));
console.log(`\nSaved baseline to ${OUT}`);
