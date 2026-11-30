"use client";

import { UserX } from "lucide-react";
import type { UserSummary } from "@hp1/shared";

import { useToast } from "@/components/ui/toast";
import { useBlockUser } from "@/hooks/api/safety";

/** Blocks a user after a confirm. The block hides both sides from each other everywhere. */
export function BlockButton({ user, className = "shrink-0 text-ink-muted hover:text-burgundy" }: { user: UserSummary; className?: string }) {
  const { show, showError } = useToast();
  const block = useBlockUser();

  const onClick = () => {
    if (!window.confirm(`Да блокираш ли ${user.nickname}? Няма да виждате сбирките, съобщенията и записите си. Можеш да отблокираш от профила.`)) {
      return;
    }
    block.mutate(user, {
      onSuccess: () => show(`${user.nickname} е блокиран.`, "success"),
      onError: showError,
    });
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={block.isPending}
      className={className}
      title="Блокирай потребител"
      aria-label={`Блокирай ${user.nickname}`}
    >
      <UserX className="h-4 w-4" />
    </button>
  );
}
