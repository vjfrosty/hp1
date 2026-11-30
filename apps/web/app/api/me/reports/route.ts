import { privateJson } from "@/lib/api/route";
import { requireUser } from "@/lib/auth/current-user";
import { listMyReports } from "@/lib/safety/reports";

/** GET /api/me/reports: the viewer's own reports with their status. */
export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  return privateJson(await listMyReports(auth.user.id));
}
