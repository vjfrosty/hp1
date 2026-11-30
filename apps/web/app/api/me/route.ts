import { clerkClient } from "@clerk/nextjs/server";
import { deleteAccountSchema } from "@hp1/shared";

import { toMe } from "@/lib/api/me";
import { errorJson, parseBody, privateJson } from "@/lib/api/route";
import { requireUser } from "@/lib/auth/current-user";
import { deleteAccount } from "@/lib/gdpr/cleanup";
import { GDPR_LIMITS } from "@/lib/gdpr/plan";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";

export async function GET() {
  const result = await requireUser();
  if (!result.ok) return result.response;
  return Response.json(await toMe(result.user), { headers: { "Cache-Control": "private, no-store" } });
}

/**
 * DELETE /api/me — erases the account here, then at Clerk.
 *
 * The local cleanup runs first because it is ours to guarantee. If Clerk then
 * fails, the user is still signed in and gets an error, so a retry from the
 * same dialog re-runs the cleanup (idempotent, now a no-op) and the Clerk
 * call. An already anonymised row is let through for exactly that retry.
 */
export async function DELETE(req: Request) {
  const auth = await requireUser({ allowDeleted: true });
  if (!auth.ok) return auth.response;
  const limit = await rateLimit(`gdpr-delete:${auth.user.id}`, GDPR_LIMITS.deleteAccount);
  if (!limit.ok) return tooManyRequests(limit.retryAfter);
  const body = await parseBody(req, deleteAccountSchema);
  if (!body.ok) return body.response;

  await deleteAccount(auth.user.id);
  try {
    await (await clerkClient()).users.deleteUser(auth.user.clerkUserId);
  } catch (error) {
    // Already gone at Clerk (a retry, or deleted in the dashboard) is success.
    if ((error as { status?: unknown }).status !== 404) {
      console.error("[gdpr] Clerk deleteUser failed after the local cleanup", error);
      return errorJson(502, "conflict", "Данните са изтрити, но профилът за вход не беше премахнат. Опитайте отново.");
    }
  }
  return privateJson({ deleted: true });
}
