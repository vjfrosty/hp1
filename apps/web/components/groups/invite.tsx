"use client";

import type { GroupDTO } from "@hp1/shared";
import { Copy, KeyRound } from "lucide-react";
import { useState } from "react";

import { useToast } from "@/components/ui/toast";
import { useJoinGroup } from "@/hooks/api/community";

import { groupInviteUrl, inviteCodeFromInput } from "./invite-code";
import { inputClass, labelClass, primaryButton, secondaryButton } from "./ui";

/**
 * Join with an invite code or a pasted invite link. With `groupId` it joins
 * that group; without, the code alone picks the group.
 */
export function JoinCodeForm({
  groupId,
  initialCode = "",
  onJoined,
  onCancel,
}: {
  groupId?: string;
  initialCode?: string;
  onJoined?: (group: GroupDTO) => void;
  onCancel?: () => void;
}) {
  const { show, showError } = useToast();
  const join = useJoinGroup(groupId);
  const [value, setValue] = useState(initialCode);
  const inputId = `join-code-${groupId ?? "any"}`;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = inviteCodeFromInput(value);
    if (!code) return show("Въведи кода за покана.", "error");
    join.mutate(code, {
      onSuccess: (g) => {
        show(`Добре дошъл в „${g.name}“!`, "success");
        onJoined?.(g);
      },
      onError: showError,
    });
  };

  return (
    <form onSubmit={submit} className="space-y-2">
      <label htmlFor={inputId} className={labelClass}>
        Код или линк за покана от член на дружината
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={inputId}
          value={value}
          maxLength={300}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setValue(e.target.value)}
          placeholder="напр. a7Kp2mQx9TzR"
          className={`${inputClass} font-mono`}
        />
        <div className="flex shrink-0 gap-2">
          {onCancel ? (
            <button type="button" onClick={onCancel} className={secondaryButton}>
              Отказ
            </button>
          ) : null}
          <button type="submit" disabled={join.isPending} className={primaryButton}>
            <KeyRound className="h-4 w-4" />
            Влез с кода
          </button>
        </div>
      </div>
    </form>
  );
}

/** Members only: the group's invite code and a copy-link button. */
export function InviteBox({ code }: { code: string }) {
  const { show } = useToast();

  const copy = async () => {
    const url = groupInviteUrl(window.location.origin, code);
    try {
      await navigator.clipboard.writeText(url);
      show("Линкът за покана е копиран. Прати го само на приятели!", "success");
    } catch {
      show(`Покана: ${url}`);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-canvas px-3 py-2">
      <p className="text-xs text-ink-muted">
        Код за покана: <span className="select-all font-mono text-sm font-semibold text-ink">{code}</span>
      </p>
      <button
        type="button"
        onClick={copy}
        className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl px-2 text-xs font-semibold text-tavern hover:underline"
      >
        <Copy className="h-3.5 w-3.5" />
        Копирай линка
      </button>
    </div>
  );
}
