import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  timeout: 60_000,
  retries: 0,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:8080",
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "npx tsx src/index.ts",
      url: "http://127.0.0.1:4000/api/health",
      cwd: "./apps/api",
      reuseExistingServer: true,
      timeout: 120_000,
      // Raise the API rate limits so the whole suite can run in one pass on one server.
      env: { PORT: "4000", RATE_LIMIT_MULTIPLIER: "20" },
    },
    {
      command: "npm run dev",
      url: "http://127.0.0.1:8080",
      reuseExistingServer: true,
      timeout: 120_000,
      env: { PORT: "8080" },
    },
  ],
});
