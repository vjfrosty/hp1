"use client";

import { createContext, useCallback, useContext, useState } from "react";

import { isSessionExpired } from "@/lib/api/client";

type Tone = "info" | "success" | "error";
interface ToastAction {
  label: string;
  href: string;
}
interface Toast {
  id: number;
  text: string;
  tone: Tone;
  action?: ToastAction;
}

const ToastContext = createContext<{ show: (text: string, tone?: Tone) => void; showError: (error: unknown) => void } | null>(null);

/** Sign-in page that returns the user to where the session expired. */
function signInHref(): string {
  const back = `${window.location.pathname}${window.location.search}`;
  return `/sign-in?redirect_url=${encodeURIComponent(back)}`;
}

/**
 * App-wide toasts (replaces legacy useAppStore.showToast). `showError` turns a
 * SessionExpiredError into a sign-in prompt with a link back to this page, and
 * any other error into its (Bulgarian) message.
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((toast: Omit<Toast, "id">, ms: number) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { ...toast, id }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), ms);
  }, []);
  const show = useCallback((text: string, tone: Tone = "info") => push({ text, tone }, 3500), [push]);
  const showError = useCallback(
    (error: unknown) => {
      if (isSessionExpired(error)) {
        return push({ text: error.message, tone: "error", action: { label: "Влез отново", href: signInHref() } }, 10_000);
      }
      show(error instanceof Error ? error.message : "Нещо се обърка. Опитайте отново.", "error");
    },
    [push, show],
  );
  return (
    <ToastContext.Provider value={{ show, showError }}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto flex max-w-md items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-lg ${
              t.tone === "error" ? "bg-burgundy text-canvas" : t.tone === "success" ? "bg-tavern text-canvas" : "bg-ink text-canvas"
            }`}
          >
            <span>{t.text}</span>
            {t.action && (
              <a href={t.action.href} className="shrink-0 rounded-lg bg-canvas px-3 py-1.5 text-xs font-bold text-ink hover:bg-canvas/90">
                {t.action.label}
              </a>
            )}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}
