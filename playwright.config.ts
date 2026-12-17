import { defineConfig, devices } from "@playwright/test";

// End to end against a production build (`next build && next start`) on its own database,
// recreated by e2e/prepare.mts on every run. Needs the local Postgres (`npm run db:start`).

const PORT = 3200;
const ADMIN_URL = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:55422/postgres";
const E2E_URL = new URL(ADMIN_URL);
E2E_URL.pathname = "/roots_e2e";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    locale: "en-IE",
    timezoneId: "Europe/Dublin",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npx tsx --conditions=react-server e2e/prepare.mts && npx next build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    timeout: 600_000,
    reuseExistingServer: false,
    stdout: "pipe",
    env: {
      DATABASE_URL: E2E_URL.toString(),
      SESSION_SECRET: "e2e-session-secret-that-is-long-enough-for-hs256",
      CAFE_TIME_ZONE: "Europe/Dublin",
      CAFE_NAME: "Roots",
      PG_POOL_MAX: "5",
    },
  },
});
