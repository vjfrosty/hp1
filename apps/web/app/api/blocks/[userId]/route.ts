import type { UnblockResult } from "@hp1/shared";

import { notFound, privateJson, uuidParam } from "@/lib/api/route";
import { requireUser } from "@/lib/auth/current-user";
import { LIMITS, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { removeBlock } from "@/lib/safety/blocks";

type Ctx = { params: Promise<{ userId: string }> };

/** DELETE /api/blocks/[userId]: unblock. Idempotent; only the viewer's own block is removed. */
export async function DELETE(_req: Request, { params }: Ctx) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const userId = uuidParam((await params).userId);
  if (!userId) return notFound();

  const rl = await rateLimit(`block:${auth.user.id}`, LIMITS.block);
  if (!rl.ok) return tooManyRequests(rl.retryAfter);

  await removeBlock(auth.user.id, userId);
  return privateJson({ userId, blocked: false } satisfies UnblockResult);
}
