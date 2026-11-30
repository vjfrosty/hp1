import { adminReportsQuerySchema } from "@hp1/shared";

import { badRequest, privateJson } from "@/lib/api/route";
import { requireAdmin } from "@/lib/auth/admin";
import { listAdminReports } from "@/lib/safety/reports";

/** GET /api/admin/reports?status=open|actioned|dismissed. Admin only (else 403). */
export async function GET(req: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const status = new URL(req.url).searchParams.get("status") ?? undefined;
  const query = adminReportsQuerySchema.safeParse({ status: status || undefined });
  if (!query.success) return badRequest("Невалиден статус");

  return privateJson(await listAdminReports(query.data.status));
}
