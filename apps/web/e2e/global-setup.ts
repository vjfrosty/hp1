// Runs once in the Playwright runner, before the project's web server starts.
// Every step converges: a second run reuses the same Clerk users.
import { clerkSetup } from "@clerk/testing/playwright";

import { resetLocalState } from "./db";
import { loadE2EEnv } from "./env";
import { clerkBackend, ensureE2EUsers } from "./users";

export default async function globalSetup(): Promise<void> {
  loadE2EEnv();
  // dotenv off: apps/web/.env.local may hold the shared Neon DATABASE_URL.
  await clerkSetup({ dotenv: false });

  const users = await ensureE2EUsers(clerkBackend());
  process.env.E2E_USERS = JSON.stringify(users);
  // The web server and the workers start after this and inherit both.
  process.env.ADMIN_USER_IDS = users.admin.clerkId;

  try {
    await resetLocalState(Object.values(users).map((u) => u.clerkId));
  } catch (error) {
    throw new Error(`[e2e] local database unreachable; run \`npm run e2e:db\` first. ${String(error)}`);
  }
}
