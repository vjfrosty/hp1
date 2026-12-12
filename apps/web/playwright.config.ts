import { defineConfig, devices } from "@playwright/test";

import { E2E_BASE_URL, E2E_DATABASE_URL, E2E_PORT, loadE2EEnv } from "./e2e/env";

// Clerk dev keys into process.env, for the runner, the workers and the server.
const { secretKey, publishableKey } = loadE2EEnv();

const start = `npx next start --port ${E2E_PORT}`;

export default defineConfig({
  testDir: "./e2e/specs",
  globalSetup: "./e2e/global-setup.ts",
  // The specs share three Clerk users, so they run one at a time.
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: E2E_BASE_URL,
    locale: "bg-BG",
    timezoneId: "Europe/Sofia",
    // The offline spec opts back in with test.use({ serviceWorkers: "allow" }).
    serviceWorkers: "block",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      // A project server starts after globalSetup, so it inherits ADMIN_USER_IDS from it.
      webServer: {
        // A fresh build every run: the Clerk publishable key is inlined at build time.
        command: process.env.E2E_SKIP_BUILD ? start : `npx next build && ${start}`,
        url: `${E2E_BASE_URL}/api/health`,
        timeout: 600_000,
        reuseExistingServer: false,
        stdout: "ignore",
        stderr: "pipe",
        env: {
          // Both names: a shell or .env.local DATABASE_URL must never reach the app under test.
          DATABASE_URL: E2E_DATABASE_URL,
          DATABASE_URL_UNPOOLED: E2E_DATABASE_URL,
          CLERK_SECRET_KEY: secretKey,
          NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: publishableKey,
          NEXT_TELEMETRY_DISABLED: "1",
        },
      },
    },
  ],
});
