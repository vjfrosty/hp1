import { notFound } from "next/navigation";
import { auth } from "@clerk/nextjs/server";

import { ReportsQueue } from "@/components/admin/ReportsQueue";
import { isAdmin } from "@/lib/auth/admin";
import { isServerAuthConfigured } from "@/lib/auth/current-user";

// Decided per request: never prerender an admin answer at build time.
export const dynamic = "force-dynamic";

export const metadata = { title: "Сигнали за модерация — АЙДЕ ПО ЕДНА!", robots: { index: false, follow: false } };

/**
 * Admin moderation queue. proxy.ts already sends non-admins away; this check
 * stands on its own, and /api/admin/** checks again on every request.
 */
export default async function AdminReportsPage() {
  if (!isServerAuthConfigured()) notFound();
  const { userId } = await auth();
  if (!userId || !(await isAdmin(userId))) notFound();
  return <ReportsQueue />;
}
