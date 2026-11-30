"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Flag, Gavel } from "lucide-react";
import type { Me, ReportStatus, ReportTargetType } from "@hp1/shared";

import { Avatar } from "@/components/groups/ui";
import { useToast } from "@/components/ui/toast";
import { useBlocks, useMyReports, useUnblockUser } from "@/hooks/api/safety";
import { getJson } from "@/lib/api/client";

export const REPORT_STATUS_LABEL: Record<ReportStatus, string> = {
  open: "Чака преглед",
  actioned: "Скрито",
  dismissed: "Отхвърлен",
};

export const REPORT_TARGET_LABEL: Record<ReportTargetType, string> = {
  event: "Сбирка",
  user: "Профил",
  message: "Съобщение",
  chronicle: "Летопис",
};

const dateFmt = new Intl.DateTimeFormat("bg-BG", { timeZone: "Europe/Sofia", day: "numeric", month: "short" });

/** „Блокирани профили“ with unblock (legacy ProfileView blocked list). */
export function BlockedList() {
  const { show, showError } = useToast();
  const blocks = useBlocks();
  const unblock = useUnblockUser();

  return (
    <div className="space-y-2 border-t border-line pt-3">
      <p className="text-xs font-semibold text-ink">Блокирани профили</p>
      {blocks.isPending && <p className="text-xs text-ink-muted">Зареждане…</p>}
      {blocks.isError && <p className="text-xs text-burgundy">{blocks.error.message}</p>}
      {blocks.data?.length === 0 && <p className="text-xs text-ink-muted">Няма блокирани профили.</p>}
      {blocks.data && blocks.data.length > 0 && (
        <ul className="divide-y divide-line/70">
          {blocks.data.map((b) => (
            <li key={b.id} className="flex items-center justify-between gap-3 py-2">
              <span className="flex min-w-0 items-center gap-2 text-sm text-ink">
                <Avatar user={b} />
                <span className="truncate">{b.nickname}</span>
              </span>
              <button
                type="button"
                onClick={() =>
                  unblock.mutate(b.id, { onSuccess: () => show(`${b.nickname} е отблокиран.`, "success"), onError: showError })
                }
                className="min-h-[36px] shrink-0 text-xs font-semibold text-tavern hover:underline"
              >
                Отблокирай
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** „Моите сигнали“: the viewer's reports and what happened to them. */
export function MyReportsCard() {
  const reports = useMyReports();

  return (
    <section className="space-y-3 rounded-2xl border border-line bg-surface p-6">
      <h2 className="flex items-center gap-2 font-display text-xl font-bold text-ink">
        <Flag className="h-5 w-5 text-burgundy" />
        Моите сигнали
      </h2>
      {reports.isPending && <p className="text-xs text-ink-muted">Зареждане…</p>}
      {reports.isError && <p className="text-xs text-burgundy">{reports.error.message}</p>}
      {reports.data?.length === 0 && (
        <p className="text-xs text-ink-muted">Нямаш подадени сигнали. Флагчето до сбирка, съобщение или запис изпраща сигнал.</p>
      )}
      {reports.data && reports.data.length > 0 && (
        <ul className="divide-y divide-line/70">
          {reports.data.map((r) => (
            <li key={r.id} className="space-y-0.5 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-sm font-semibold text-ink">
                  {REPORT_TARGET_LABEL[r.targetType]}: {r.targetLabel}
                </p>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    r.status === "open" ? "bg-brass/15 text-brass" : r.status === "actioned" ? "bg-tavern/10 text-tavern" : "bg-surface-muted text-ink-muted"
                  }`}
                >
                  {REPORT_STATUS_LABEL[r.status]}
                </span>
              </div>
              <p className="truncate text-xs text-ink-muted">
                <span className="font-mono">{dateFmt.format(new Date(r.createdAt))}</span> · {r.reason}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Link to the moderation queue, shown only when /api/me says the viewer is an admin. */
export function AdminQueueLink() {
  const me = useQuery({ queryKey: ["me"], queryFn: () => getJson<Me>("/api/me") });
  if (!me.data?.isAdmin) return null;
  return (
    <Link
      href="/admin/reports"
      className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-semibold text-ink hover:bg-surface-muted"
    >
      <Gavel className="h-4 w-4 text-burgundy" />
      Опашка със сигнали (админ)
    </Link>
  );
}
