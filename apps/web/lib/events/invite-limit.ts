import "server-only";

import { LIMITS, clientIp, rateLimit, tooManyRequests, type RateLimitResult } from "@/lib/rate-limit";

type HasHeaders = { headers: Pick<Headers, "get"> };

/** Per-IP key shared by every surface that accepts a code, so they draw on one budget. */
function ipKey(source: HasHeaders): string {
  return `invite:${clientIp(source)}`;
}

/**
 * Rate-limits invite-code lookups per IP and per user (AGENTS.md rule 9), so
 * codes cannot be brute-forced through any route that accepts one. Call it
 * before getEventAccess() whenever a code is supplied. Returns a 429 response
 * or null.
 */
export async function limitInviteLookup(req: Request, userId: string): Promise<Response | null> {
  for (const key of [ipKey(req), `invite-user:${userId}`]) {
    const limit = await rateLimit(key, LIMITS.inviteLookup);
    if (!limit.ok) return tooManyRequests(limit.retryAfter);
  }
  return null;
}

/** The per-IP half alone, for the public `/i/[code]` landing, which has no user. */
export function limitInviteLookupByIp(source: HasHeaders): Promise<RateLimitResult> {
  return rateLimit(ipKey(source), LIMITS.inviteLookup);
}
