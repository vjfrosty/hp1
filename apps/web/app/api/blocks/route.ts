import { blockUserSchema } from "@hp1/shared";

import { badRequest, notFound, parseBody, privateJson } from "@/lib/api/route";
import { requireAdultUser, requireUser } from "@/lib/auth/current-user";
import { LIMITS, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { addBlock, findUserTarget, listBlocked } from "@/lib/safety/blocks";
import { checkUserTarget } from "@/lib/safety/rules";

/** GET /api/blocks: the people the viewer blocked. */
export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  return privateJson(await listBlocked(auth.user.id));
}

/**
 * POST /api/blocks {userId}. Idempotent. The block applies in both directions
 * in every query (AGENTS.md rule 5) through lib/social/blocks.ts.
 */
export async function POST(req: Request) {
  const auth = await requireAdultUser();
  if (!auth.ok) return auth.response;
  const me = auth.user;

  const body = await parseBody(req, blockUserSchema);
  if (!body.ok) return body.response;
  const { userId } = body.data;

  const rl = await rateLimit(`block:${me.id}`, LIMITS.block);
  if (!rl.ok) return tooManyRequests(rl.retryAfter);

  const check = checkUserTarget(me.id, userId, await findUserTarget(userId));
  if (check === "self") return badRequest("Не можете да блокирате себе си");
  if (check === "not_found") return notFound("Потребителят не е намерен");

  return privateJson(await addBlock(me.id, userId));
}
