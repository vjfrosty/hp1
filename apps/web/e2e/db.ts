// Direct access to the local e2e database, for test setup only. Refuses any
// host that is not this machine.
import { neon, neonConfig } from "@neondatabase/serverless";

import { applyLocalNeonProxy, isLocalDatabaseUrl } from "../lib/db/local-proxy.mjs";
import { E2E_DATABASE_URL } from "./env";

export function localSql() {
  if (!isLocalDatabaseUrl(E2E_DATABASE_URL)) throw new Error("[e2e] refusing a non-local database");
  applyLocalNeonProxy(neonConfig, E2E_DATABASE_URL);
  return neon(E2E_DATABASE_URL);
}

/**
 * Undoes what earlier runs left behind that would change this run's outcome:
 * write rate-limit counters and blocks between the test users.
 */
export async function resetLocalState(clerkIds: string[]): Promise<void> {
  const sql = localSql();
  await sql`delete from rate_limits`;
  await sql`
    delete from blocks
    where blocker_id in (select id from users where clerk_user_id = any(${clerkIds}))
       or blocked_id in (select id from users where clerk_user_id = any(${clerkIds}))`;
}

/** Clears the 18+ confirmation so the age gate shows again. */
export async function resetAgeConfirmation(clerkId: string): Promise<void> {
  const sql = localSql();
  await sql`update users set age_confirmed_at = null where clerk_user_id = ${clerkId}`;
}
