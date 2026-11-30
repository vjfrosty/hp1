import { joinGroupSchema } from "@hp1/shared";

import { forbidden, notFound, parseBody, privateJson } from "@/lib/api/route";
import { requireUser } from "@/lib/auth/current-user";
import { addMember, groupIdByInviteCode, loadGroup } from "@/lib/community/groups";
import { limitWrite } from "@/lib/community/limits";
import { limitInviteLookup } from "@/lib/events/invite-limit";

/**
 * POST /api/groups/join { code } — joins the group the invite code belongs
 * to (the code alone, as shared by a member) and returns its GroupDTO.
 */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  if (!auth.user.ageConfirmedAt) return forbidden("Age confirmation required");
  const limited = await limitWrite("membership", auth.user.id);
  if (limited) return limited;
  const body = await parseBody(req, joinGroupSchema);
  if (!body.ok) return body.response;
  // Rate-limited per IP and per user like event invite lookups (AGENTS.md rule 9).
  const lookupLimited = await limitInviteLookup(req, auth.user.id);
  if (lookupLimited) return lookupLimited;

  const id = await groupIdByInviteCode(body.data.code);
  if (!id) return notFound("Няма дружина с този код");
  await addMember(id, auth.user.id);
  return privateJson(await loadGroup(auth.user.id, id));
}
