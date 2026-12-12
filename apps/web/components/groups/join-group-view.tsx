"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { JoinCodeForm } from "./invite";

/** Landing for a shared group invite link: the code is filled in, one tap joins. */
export function JoinGroupView({ code }: { code: string }) {
  const router = useRouter();
  return (
    <div className="space-y-5">
      <Link href="/groups" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" />
        Всички дружини
      </Link>
      <div className="space-y-4 rounded-2xl border border-line bg-surface p-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink">Покана за дружина</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Член на дружината ти е пратил код. С него виждаш сбирките „само за приятели“ и гласуваш за общ час.
          </p>
        </div>
        <JoinCodeForm initialCode={code} onJoined={(g) => router.replace(`/groups/${g.id}`)} />
      </div>
    </div>
  );
}
