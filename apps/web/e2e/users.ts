// Clerk test users in the DEVELOPMENT instance, created on first run and
// reused after. `+clerk_test` addresses never receive mail.
import { createClerkClient, type ClerkClient } from "@clerk/backend";

export type E2EUserKey = "alice" | "bob" | "admin";

export interface E2EUser {
  clerkId: string;
  email: string;
  /** The app's nickname for this user: Clerk first + last name. */
  nickname: string;
}

export type E2EUsers = Record<E2EUserKey, E2EUser>;

const FIXED: Record<E2EUserKey, { email: string; firstName: string; lastName: string }> = {
  alice: { email: "e2e-alice+clerk_test@example.com", firstName: "E2E", lastName: "Alice" },
  bob: { email: "e2e-bob+clerk_test@example.com", firstName: "E2E", lastName: "Bob" },
  admin: { email: "e2e-admin+clerk_test@example.com", firstName: "E2E", lastName: "Admin" },
};

export function clerkBackend(): ClerkClient {
  const secretKey = process.env.CLERK_SECRET_KEY ?? "";
  if (!secretKey.startsWith("sk_test_")) throw new Error("[e2e] refusing a Clerk key that is not a development key");
  return createClerkClient({ secretKey });
}

/** The user with this email, created if missing. Safe to run any number of times. */
export async function ensureClerkUser(
  clerk: ClerkClient,
  spec: { email: string; firstName: string; lastName: string },
): Promise<E2EUser> {
  const nickname = `${spec.firstName} ${spec.lastName}`;
  const found = await clerk.users.getUserList({ emailAddress: [spec.email] });
  const existing = found.data[0];
  if (existing) return { clerkId: existing.id, email: spec.email, nickname };
  const created = await clerk.users.createUser({
    emailAddress: [spec.email],
    firstName: spec.firstName,
    lastName: spec.lastName,
    skipPasswordRequirement: true,
  });
  return { clerkId: created.id, email: spec.email, nickname };
}

export async function ensureE2EUsers(clerk: ClerkClient): Promise<E2EUsers> {
  const entries = await Promise.all(
    (Object.keys(FIXED) as E2EUserKey[]).map(async (key) => [key, await ensureClerkUser(clerk, FIXED[key])] as const),
  );
  return Object.fromEntries(entries) as E2EUsers;
}

/** Set by global-setup.ts in the runner; workers inherit it. */
export function e2eUsers(): E2EUsers {
  const raw = process.env.E2E_USERS;
  if (!raw) throw new Error("[e2e] E2E_USERS is not set: run through playwright.config.ts");
  return JSON.parse(raw) as E2EUsers;
}

/** A user for one test run only (account deletion). The caller deletes it. */
export function throwawayUser(label: string): { email: string; firstName: string; lastName: string } {
  const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return { email: `e2e-${label}-${stamp}+clerk_test@example.com`, firstName: "E2E", lastName: `Throwaway ${stamp}` };
}
