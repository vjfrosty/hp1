import { ageConfirmationSchema } from "@hp1/shared";

import { toMe } from "@/lib/api/me";
import { badRequest } from "@/lib/api/route";
import { requireUser } from "@/lib/auth/current-user";
import { limitWrite } from "@/lib/community/limits";
import { confirmAge } from "@/lib/db/users";

/** Records the 18+ confirmation as a timestamp. No birth date is stored. */
export async function POST(req: Request) {
  const result = await requireUser();
  if (!result.ok) return result.response;

  // Every write route is rate-limited (AGENTS.md rule 9); this one shares the profile bucket.
  const limited = await limitWrite("profile", result.user.id);
  if (limited) return limited;

  const parsed = ageConfirmationSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest();

  const user = await confirmAge(result.user.id);
  return Response.json(await toMe(user), { headers: { "Cache-Control": "private, no-store" } });
}
