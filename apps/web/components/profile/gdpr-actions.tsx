"use client";

import { useClerk } from "@clerk/nextjs";
import { DELETE_ACCOUNT_CONFIRM_WORD, GDPR_EXPORT_FILE_NAME } from "@hp1/shared";
import { useQueryClient } from "@tanstack/react-query";
import { Download, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { inputClass, secondaryButton } from "@/components/groups/ui";
import { useToast } from "@/components/ui/toast";
import { getBlob, sendJson } from "@/lib/api/client";
import { isClerkConfigured } from "@/lib/auth/config";

/** GDPR export download and account deletion (legacy exportPersonalData / deleteAllPersonalData). */
export function GdprActions() {
  const { show, showError } = useToast();
  const [exporting, setExporting] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const download = async () => {
    setExporting(true);
    try {
      const url = URL.createObjectURL(await getBlob("/api/me/export"));
      const a = document.createElement("a");
      a.href = url;
      a.download = GDPR_EXPORT_FILE_NAME;
      a.click();
      URL.revokeObjectURL(url);
      show("Личните ви данни (GDPR експорт) са изтеглени.", "success");
    } catch (error) {
      showError(error);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-2.5 border-t border-line pt-4">
      <button
        type="button"
        onClick={() => void download()}
        disabled={exporting}
        className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-line bg-canvas px-4 py-2.5 text-xs font-semibold text-ink hover:bg-surface-muted disabled:opacity-60"
      >
        <Download className="h-4 w-4" />
        {exporting ? "Подготвяме файла…" : "Изтегли моите данни (GDPR JSON)"}
      </button>
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-burgundy/40 px-4 py-2.5 text-xs font-semibold text-burgundy hover:bg-burgundy/10"
      >
        <Trash2 className="h-4 w-4" />
        Изтрий профила и личните данни
      </button>
      {confirming && isClerkConfigured ? <DeleteAccountDialog onClose={() => setConfirming(false)} /> : null}
    </div>
  );
}

function DeleteAccountDialog({ onClose }: { onClose: () => void }) {
  const { signOut } = useClerk();
  const queryClient = useQueryClient();
  const router = useRouter();
  const { showError } = useToast();
  const [word, setWord] = useState("");
  const [pending, setPending] = useState(false);
  const ready = word.trim() === DELETE_ACCOUNT_CONFIRM_WORD;

  const erase = async () => {
    setPending(true);
    try {
      await sendJson("/api/me", "DELETE", { confirm: DELETE_ACCOUNT_CONFIRM_WORD });
    } catch (error) {
      showError(error);
      setPending(false);
      return;
    }
    // Drop the erased account's cached data, then leave. The Clerk user is
    // already gone, so signOut may fail; go home either way.
    queryClient.clear();
    await signOut({ redirectUrl: "/" }).catch(() => router.replace("/"));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-account-heading"
    >
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-line bg-surface p-6 shadow-2xl">
        <h2 id="delete-account-heading" className="font-display text-xl font-bold text-ink">
          Изтриване на профила
        </h2>
        <ul className="space-y-1.5 text-sm leading-relaxed text-ink-muted">
          <li>• Предстоящите ви сбирки се отменят и участниците получават известие.</li>
          <li>• Съобщенията ви в чата остават като „изтрит участник“.</li>
          <li>• Хрониките, мъдростите, гласовете и членствата ви се изтриват.</li>
          <li>• Профилът за вход също се изтрива. Това не може да се отмени.</li>
        </ul>
        <label className="block space-y-1.5 text-sm text-ink">
          <span>
            Напишете <strong>{DELETE_ACCOUNT_CONFIRM_WORD}</strong>, за да потвърдите:
          </span>
          <input
            value={word}
            onChange={(e) => setWord(e.target.value)}
            autoFocus
            autoComplete="off"
            className={inputClass}
          />
        </label>
        <div className="flex gap-2">
          <button type="button" onClick={onClose} disabled={pending} className={`${secondaryButton} flex-1`}>
            Отказ
          </button>
          <button
            type="button"
            onClick={() => void erase()}
            disabled={!ready || pending}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-burgundy px-4 py-2.5 text-sm font-semibold text-canvas disabled:opacity-60"
          >
            <Trash2 className="h-4 w-4" />
            {pending ? "Изтриваме…" : "Изтрий завинаги"}
          </button>
        </div>
      </div>
    </div>
  );
}
