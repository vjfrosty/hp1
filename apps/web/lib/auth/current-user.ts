import "server-only";

import { auth } from "@clerk/nextjs/server";

import { ageRequired, authNotConfigured, unauthorized } from "@/lib/api/route";
import { isClerkConfigured } from "@/lib/auth/config";
import { getOrCreateUser, type UserRow } from "@/lib/db/users";

export type AuthResult =
  | { ok: true; user: UserRow }
  | { ok: false; response: Response };

/** True when the server has everything Clerk needs to verify a session. */
export function isServerAuthConfigured(): boolean {
  return isClerkConfigured && Boolean(process.env.CLERK_SECRET_KEY);
}

/**
 * The signed-in user's local `users` row, or the response to send instead.
 *
 * Fails closed: with Clerk unconfigured this is 503, never an anonymous user
 * (AGENTS.md rule 1). Every protected route handler calls this itself; the
 * proxy is not the authority for the API.
 */
export async function requireUser(opts: { allowDeleted?: boolean } = {}): Promise<AuthResult> {
  if (!isServerAuthConfigured()) return { ok: false, response: authNotConfigured() };
  const { userId } = await auth();
  if (!userId) return { ok: false, response: unauthorized() };
  const user = await getOrCreateUser(userId);
  // An erased account (GDPR delete) is a tombstone, not a user. Only the
  // delete route itself lets it through, to retry the Clerk deletion.
  if (user.deletedAt && !opts.allowDeleted) return { ok: false, response: unauthorized() };
  return { ok: true, user };
}

/**
 * `requireUser()` plus the server-side 18+ check (AGENTS.md rule 2). Use it on
 * every route that joins, creates or posts.
 */
export async function requireAdultUser(): Promise<AuthResult> {
  const result = await requireUser();
  if (!result.ok) return result;
  if (!result.user.ageConfirmedAt) return { ok: false, response: ageRequired() };
  return result;
}
