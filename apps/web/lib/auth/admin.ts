import "server-only";

import { auth } from "@clerk/nextjs/server";

import { forbidden } from "@/lib/api/route";
import { requireUser, type AuthResult } from "@/lib/auth/current-user";
import { isAdminFromClaims, parseAdminIds } from "@/lib/safety/rules";

/**
 * Admin comes from Clerk `publicMetadata.role` (exposed through session claims)
 * or the `ADMIN_USER_IDS` env list. Never from a request body.
 */
export function adminUserIds(): Set<string> {
  return parseAdminIds(process.env.ADMIN_USER_IDS);
}

export async function isAdmin(clerkUserId: string): Promise<boolean> {
  if (adminUserIds().has(clerkUserId)) return true;
  const { sessionClaims } = await auth();
  return isAdminFromClaims(clerkUserId, sessionClaims, new Set());
}

/** `requireUser()` plus the admin check: 403 for everyone else. */
export async function requireAdmin(): Promise<AuthResult> {
  const result = await requireUser();
  if (!result.ok) return result;
  if (!(await isAdmin(result.user.clerkUserId))) return { ok: false, response: forbidden("Само за администратори") };
  return result;
}
