"use client";

import { useState } from "react";
import Link from "next/link";
import { EyeOff, Gavel, X } from "lucide-react";
import { REPORT_STATUSES, type AdminReportDTO, type ReportStatus } from "@hp1/shared";

import { EmptyState, ErrorState, SkeletonList } from "@/components/groups/ui";
import { REPORT_STATUS_LABEL, REPORT_TARGET_LABEL } from "@/components/profile/safety-cards";
import { useToast } from "@/components/ui/toast";
import { useAdminReports, useReportAction } from "@/hooks/api/safety";
import { isHideable } from "@/lib/safety/rules";

const TAB_LABEL: Record<ReportStatus, string> = { open: "Отворени", actioned: "Скрити", dismissed: "Отхвърлени" };

const timeFmt = new Intl.DateTimeFormat("bg-BG", {
  timeZone: "Europe/Sofia",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

/** /admin/reports: a human decides every report (AGENTS.md rule 10). */
export function ReportsQueue() {
  const [status, setStatus] = useState<ReportStatus>("open");
  const reports = useAdminReports(status);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 font-display text-3xl font-bold text-ink">
          <Gavel className="h-7 w-7 text-burgundy" />
          Сигнали за модерация
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          „Скрий“ маха сбирката, съобщението или записа за всички, организатора и автора също. Профил може само да се отхвърли.
        </p>
      </div>

      <div role="tablist" aria-label="Статус" className="flex gap-1 rounded-xl bg-surface-muted p-1">
        {REPORT_STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={status === s}
            onClick={() => setStatus(s)}
            className={`min-h-[42px] flex-1 rounded-lg px-4 py-2 text-sm font-semibold ${
              status === s ? "bg-surface text-ink shadow-xs" : "text-ink-muted hover:text-ink"
            }`}
          >
            {TAB_LABEL[s]}
          </button>
        ))}
      </div>

      {reports.isPending && <SkeletonList count={3} className="h-32" />}
      {reports.isError && <ErrorState error={reports.error} onRetry={() => void reports.refetch()} />}
      {reports.data?.length === 0 && <EmptyState title={status === "open" ? "Няма отворени сигнали" : "Няма сигнали тук"} />}
      {reports.data && reports.data.length > 0 && (
        <ul className="space-y-4">
          {reports.data.map((r) => (
            <ReportRow key={r.id} report={r} />
          ))}
        </ul>
      )}
    </div>
  );
}

function ReportRow({ report: r }: { report: AdminReportDTO }) {
  const { show, showError } = useToast();
  const act = useReportAction();
  const canHide = isHideable(r.targetType) && !r.targetGone;

  // mutateAsync, not mutate callbacks: the optimistic update removes this row
  // at once, and an unmounted row's mutate callbacks never run.
  const run = (action: "hide" | "dismiss") =>
    act.mutateAsync({ id: r.id, action }).then(
      (res) => show(action === "hide" ? `Скрито. Затворени сигнали: ${res.closed}.` : "Сигналът е отхвърлен.", "success"),
      showError,
    );

  return (
    <li className="space-y-3 rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
        <span className="font-semibold text-burgundy">{REPORT_TARGET_LABEL[r.targetType]}</span>
        <span>
          <span className="font-mono">{timeFmt.format(new Date(r.createdAt))}</span> · от {r.reporter?.nickname ?? "изтрит профил"}
          {r.status !== "open" && ` · ${REPORT_STATUS_LABEL[r.status]}`}
        </span>
      </div>

      <div>
        <p className="font-semibold text-ink">
          {r.targetLabel}
          {r.targetHidden && <span className="ml-2 rounded-full bg-surface-muted px-2 py-0.5 text-[11px] text-ink-muted">скрито</span>}
          {r.targetGone && <span className="ml-2 rounded-full bg-surface-muted px-2 py-0.5 text-[11px] text-ink-muted">изтрито</span>}
        </p>
        {r.targetPreview && <p className="mt-1 whitespace-pre-line text-sm text-ink-muted">{r.targetPreview}</p>}
        {r.eventId && !r.targetHidden && r.targetType !== "event" && (
          <Link href={`/events/${r.eventId}`} className="mt-1 inline-block text-xs font-semibold text-tavern hover:underline">
            Към сбирката
          </Link>
        )}
      </div>

      <p className="rounded-xl bg-surface-muted/75 p-3 text-sm text-ink">
        <span className="text-xs font-semibold text-ink-muted">Причина: </span>
        {r.reason}
      </p>

      {r.status === "open" && (
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            disabled={act.isPending}
            onClick={() => run("dismiss")}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line px-4 py-2 text-xs font-semibold text-ink-muted hover:text-ink disabled:opacity-60"
          >
            <X className="h-4 w-4" />
            Отхвърли
          </button>
          {canHide && (
            <button
              type="button"
              disabled={act.isPending}
              onClick={() => {
                if (window.confirm("Да скрием ли съдържанието за всички? Отворените сигнали за него се затварят.")) run("hide");
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-burgundy px-4 py-2 text-xs font-semibold text-canvas disabled:opacity-60"
            >
              <EyeOff className="h-4 w-4" />
              Скрий
            </button>
          )}
        </div>
      )}
    </li>
  );
}
