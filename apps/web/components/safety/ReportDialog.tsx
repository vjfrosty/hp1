"use client";

import { useEffect, useId, useState } from "react";
import { Flag, ShieldAlert } from "lucide-react";
import { REPORT_REASONS, REPORT_REASON_MAX_LENGTH, type ReportTargetType } from "@hp1/shared";

import { useToast } from "@/components/ui/toast";
import { useReport } from "@/hooks/api/safety";

export interface ReportTarget {
  type: ReportTargetType;
  id: string;
  /** What the dialog names, e.g. the event title or a nickname. */
  name: string;
}

const TYPE_LABEL: Record<ReportTargetType, string> = {
  event: "сбирка",
  user: "профил",
  message: "съобщение",
  chronicle: "запис в летописа",
};

/** The text the server stores: the preset reason, plus the optional note. */
export function reportReasonText(preset: string, note: string): string {
  const extra = note.trim();
  return extra ? `${preset}: ${extra}` : preset;
}

/** Modal "Докладвай за модерация" (legacy EventDetailView report modal). */
export function ReportDialog({ target, onClose }: { target: ReportTarget; onClose: () => void }) {
  const { show, showError } = useToast();
  const report = useReport();
  const [preset, setPreset] = useState<string>(REPORT_REASONS[0]);
  const [note, setNote] = useState("");
  const headingId = useId();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    report.mutate(
      { targetType: target.type, targetId: target.id, reason: reportReasonText(preset, note) },
      {
        onSuccess: () => {
          show("Сигналът е изпратен. Модератор ще го прегледа.", "success");
          onClose();
        },
        onError: showError,
      },
    );
  };

  // Long notes stay within the server limit together with the preset text.
  const noteMax = REPORT_REASON_MAX_LENGTH - preset.length - 2;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4" onClick={onClose}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md space-y-4 rounded-2xl border border-line bg-surface p-6"
      >
        <div className="flex items-center gap-2 text-burgundy">
          <ShieldAlert className="h-5 w-5" />
          <h3 id={headingId} className="font-display text-lg font-bold text-ink">
            Докладвай за модерация
          </h3>
        </div>
        <p className="text-sm text-ink-muted">
          Сигнал за {TYPE_LABEL[target.type]}: <strong className="text-ink">{target.name}</strong>
        </p>
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-ink-muted">Причина</span>
          <select
            value={preset}
            onChange={(e) => setPreset(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink"
          >
            {REPORT_REASONS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-ink-muted">Подробности (по желание)</span>
          <textarea
            value={note}
            maxLength={noteMax}
            rows={3}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Какво се случи?"
            className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink"
          />
        </label>
        <p className="text-xs text-ink-muted">Сигналът се преглежда от човек. Другата страна не вижда кой го е подал.</p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-xl border border-line px-4 py-2 text-xs font-semibold text-ink-muted hover:text-ink"
          >
            Отказ
          </button>
          <button
            type="submit"
            disabled={report.isPending}
            className="min-h-[40px] rounded-xl bg-burgundy px-4 py-2 text-xs font-semibold text-canvas disabled:opacity-60"
          >
            Изпрати сигнал
          </button>
        </div>
      </form>
    </div>
  );
}

/** Flag button that opens the report dialog for one target. */
export function ReportButton({
  target,
  className = "inline-flex items-center gap-1 text-ink-muted hover:text-burgundy",
  label,
}: {
  target: ReportTarget;
  className?: string;
  /** Visible text next to the icon; icon only when omitted. */
  label?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={className}
        title="Докладвай"
        aria-label={`Докладвай ${TYPE_LABEL[target.type]}`}
      >
        <Flag className="h-3.5 w-3.5" />
        {label}
      </button>
      {open && <ReportDialog target={target} onClose={() => setOpen(false)} />}
    </>
  );
}
