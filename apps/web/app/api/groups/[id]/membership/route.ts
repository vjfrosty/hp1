import { and, eq } from "drizzle-orm";
import { joinGroupSchema } from "@hp1/shared";

import { forbidden, notFound, parseBody, privateJson, uuidParam } from "@/lib/api/route";
import { requireUser } from "@/lib/auth/current-user";
import { addMember, groupExists, groupInviteCode, isGroupMember, loadGroup } from "@/lib/community/groups";
import { limitWrite } from "@/lib/community/limits";
import { db } from "@/lib/db";
import { groupMembers } from "@/lib/db/schema";
import { inviteCodeMatches } from "@/lib/events/invite";
import { limitInviteLookup } from "@/lib/events/invite-limit";

type Ctx = { params: Promise<{ id: string }> };

/**
 * POST /api/groups/[id]/membership { code } — joins with the group's invite
 * code (403 when it is missing or wrong) and returns the GroupDTO. Idempotent
 * for members. Friends-only events trust membership, so a join without the
 * code would open them to anyone (AGENTS.md rule 6).
 */
export async function POST(req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const id = uuidParam((await ctx.params).id);
  if (!id) return notFound();
  const code = await groupInviteCode(id);
  if (code === null) return notFound();
  const limited = await limitWrite("membership", auth.user.id);
  if (limited) return limited;
  if (await isGroupMember(id, auth.user.id)) return privateJson(await loadGroup(auth.user.id, id));

  if (!auth.user.ageConfirmedAt) return forbidden("Age confirmation required");
  const body = await parseBody(req, joinGroupSchema);
  if (!body.ok) return body.response;
  // Code guesses count against the invite-lookup limit, per IP and per user (AGENTS.md rule 9).
  const lookupLimited = await limitInviteLookup(req, auth.user.id);
  if (lookupLimited) return lookupLimited;
  if (!inviteCodeMatches(body.data.code, code)) return forbidden("Невалиден код за покана");

  await addMember(id, auth.user.id);
  return privateJson(await loadGroup(auth.user.id, id));
}

/** DELETE /api/groups/[id]/membership — leaves the group. Needs no code. */
export async function DELETE(_req: Request, ctx: Ctx) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const id = uuidParam((await ctx.params).id);
  if (!id || !(await groupExists(id))) return notFound();
  const limited = await limitWrite("membership", auth.user.id);
  if (limited) return limited;

  await db.delete(groupMembers).where(and(eq(groupMembers.groupId, id), eq(groupMembers.userId, auth.user.id)));
  return privateJson(await loadGroup(auth.user.id, id));
}
