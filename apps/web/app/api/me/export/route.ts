import { GDPR_EXPORT_FILE_NAME } from "@hp1/shared";

import { privateJson } from "@/lib/api/route";
import { requireUser } from "@/lib/auth/current-user";
import { buildExport } from "@/lib/gdpr/export";
import { GDPR_LIMITS } from "@/lib/gdpr/plan";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";

/** GET /api/me/export — every row the viewer owns or appears in, as a JSON download. */
export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const limit = await rateLimit(`gdpr-export:${auth.user.id}`, GDPR_LIMITS.export);
  if (!limit.ok) return tooManyRequests(limit.retryAfter);

  return privateJson(await buildExport(auth.user), {
    headers: { "Content-Disposition": `attachment; filename="${GDPR_EXPORT_FILE_NAME}"` },
  });
}
