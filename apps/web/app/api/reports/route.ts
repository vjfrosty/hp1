import { createReportSchema } from "@hp1/shared";

import { badRequest, notFound, parseBody, privateJson } from "@/lib/api/route";
import { requireAdultUser } from "@/lib/auth/current-user";
import { LIMITS, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { checkReportTarget, createReport } from "@/lib/safety/reports";

/**
 * POST /api/reports {targetType, targetId, reason}. The target must exist and
 * be visible to the reporter (else 404). 20 per day. A human handles every
 * report in /admin/reports (AGENTS.md rule 10).
 */
export async function POST(req: Request) {
  const auth = await requireAdultUser();
  if (!auth.ok) return auth.response;
  const me = auth.user;

  const body = await parseBody(req, createReportSchema);
  if (!body.ok) return body.response;
  const input = body.data;

  // Before the target check, so the 404/ok answer cannot be used to probe ids.
  const rl = await rateLimit(`report:${me.id}`, LIMITS.report);
  if (!rl.ok) return tooManyRequests(rl.retryAfter);

  const check = await checkReportTarget(me.id, input.targetType, input.targetId);
  if (check === "not_found") return notFound("Не е намерено");
  if (check === "self") return badRequest("Не можете да подадете сигнал за собственото си съдържание");
  if (check === "invalid") return badRequest("Системните съобщения не могат да се докладват");

  const { report, created } = await createReport(me.id, input);
  return privateJson(report, { status: created ? 201 : 200 });
}
