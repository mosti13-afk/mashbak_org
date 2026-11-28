import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

/** Environment for the app under test and for tests/e2e/global-setup.ts (database mashbak_e2e). */
export const E2E_ENV = {
  APP_ENV: "test",
  SITE_URL: `http://localhost:${PORT}`,
  DATABASE_URL: "postgres://mashbak_web:mashbak_web@localhost:5444/mashbak_e2e",
  DATABASE_URL_SERVICE: "postgres://mashbak_owner:mashbak_owner@localhost:5444/mashbak_e2e",
  SESSION_SECRET: "e2e-session-secret-0123456789abcdef0123456789",
  DEMO_LOGIN: "1",
  E2E_FIXED_CODE: "246810",
  ADMIN_EMAILS: "admins@mashbak.test",
  UPLOADS_DIR: ".uploads/e2e",
  // M4 (docs/plans/M4.md decision 16): cron routes in e2e, careers fetcher on fixtures (never the network).
  CRON_SECRET: "e2e-cron-secret",
  CAREERS_FIXTURES: "tests/fixtures/careers",
  // M5 (docs/plans/M5.md decision 10): the fake AI driver, never Vertex; the monthly cap stated explicitly.
  AI_FAKE: "1",
  AI_MONTHLY_CAP_USD: "50",
};

export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  globalSetup: "./tests/e2e/global-setup.ts",
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } } },
    // No screencast frames in WebKit traces: capturing them keeps the WebKit browser process busy on macOS (11 Nov 2026:
    // every call into a page took 0.2 to 1 s and the asks sweep hit its 120 s limit). DOM snapshots and network stay.
    { name: "webkit-mobile", use: { ...devices["iPhone 14"], trace: { mode: "retain-on-failure", screenshots: false } } },
  ],
  webServer: {
    // Same layout as the Docker image (output: "standalone"): server.js with static assets and public/ copied next to it.
    command: `npm run build && cp -R public .next/standalone/ && cp -R .next/static .next/standalone/.next/ && node .next/standalone/server.js`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    env: { ...E2E_ENV, PORT: String(PORT), HOSTNAME: "localhost" },
  },
});
