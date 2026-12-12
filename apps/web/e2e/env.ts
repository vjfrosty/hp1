// Environment for the Playwright suite. Loaded by playwright.config.ts, so it
// runs in the runner and in every worker. See e2e/README.md.
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { isLocalDatabaseUrl } from "../lib/db/local-proxy.mjs";

const webDir = join(dirname(fileURLToPath(import.meta.url)), "..");

export const E2E_PORT = Number(process.env.E2E_PORT || 3210);
export const E2E_BASE_URL = `http://localhost:${E2E_PORT}`;
/** Same default as `npm run e2e:db` (e2e/db.mjs). Never DATABASE_URL, which may be the shared Neon database. */
export const E2E_DATABASE_URL = process.env.E2E_DATABASE_URL || "postgres://postgres:postgres@db.localtest.me:5432/main";

/**
 * Puts the Clerk development keys into `process.env` under the names the app
 * and `@clerk/testing` read. Sources, first match wins: CLERK_E2E_* (CI
 * secrets), then CLERK_SECRET_KEY / NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY from the
 * shell or `apps/web/.env.e2e`. Refuses production keys and a non-local database.
 */
export function loadE2EEnv(): { secretKey: string; publishableKey: string } {
  const file = join(webDir, ".env.e2e");
  if (existsSync(file)) process.loadEnvFile(file);

  const secretKey = process.env.CLERK_E2E_SECRET_KEY || process.env.CLERK_SECRET_KEY || "";
  const publishableKey = process.env.CLERK_E2E_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || "";
  if (!secretKey.startsWith("sk_test_") || !publishableKey.startsWith("pk_test_")) {
    throw new Error(
      "[e2e] needs Clerk DEVELOPMENT keys (sk_test_…, pk_test_…) in CLERK_E2E_SECRET_KEY / CLERK_E2E_PUBLISHABLE_KEY " +
        "or apps/web/.env.e2e. Production keys are refused.",
    );
  }
  if (!isLocalDatabaseUrl(E2E_DATABASE_URL)) {
    throw new Error("[e2e] E2E_DATABASE_URL host must be localhost, 127.0.0.1 or *.localtest.me");
  }
  process.env.CLERK_SECRET_KEY = secretKey;
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = publishableKey;
  process.env.CLERK_PUBLISHABLE_KEY = publishableKey;
  return { secretKey, publishableKey };
}
