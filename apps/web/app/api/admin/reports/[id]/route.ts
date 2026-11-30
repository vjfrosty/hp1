import { reportActionSchema, type ReportActionResult } from "@hp1/shared";

import { badRequest, conflict, notFound, parseBody, privateJson, uuidParam } from "@/lib/api/route";
import { requireAdmin } from "@/lib/auth/admin";
import { LIMITS, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { applyReportAction } from "@/lib/safety/reports";

type Ctx = { params: Promise<{ id: string }> };

/**
 * POST /api/admin/reports/[id] {action: "hide" | "dismiss"}. Admin only (else
 * 403). `hide` sets hidden_at on the event, message or chronicle; a user has
 * no suspension column, so a user report can only be dismissed.
 */
export async function POST(req: Request, { params }: Ctx) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const id = uuidParam((await params).id);
  if (!id) return notFound();

  const body = await parseBody(req, reportActionSchema);
  if (!body.ok) return body.response;

  const rl = await rateLimit(`moderation:${auth.user.id}`, LIMITS.moderation);
  if (!rl.ok) return tooManyRequests(rl.retryAfter);

  const result = await applyReportAction(id, auth.user.id, body.data.action);
  if (!result.ok) {
    if (result.reason === "not_found") return notFound("Сигналът не е намерен");
    if (result.reason === "handled") return conflict("Сигналът вече е обработен");
    return badRequest("Профил не може да бъде скрит. Отхвърлете сигнала или блокирайте профила.");
  }
  return privateJson({ report: result.report, closed: result.closed } satisfies ReportActionResult);
}
