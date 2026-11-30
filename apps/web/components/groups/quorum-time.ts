/**
 * Pure helpers for quorum-slot times. The server takes `startsAt` as an ISO
 * timestamp with offset, in the future and at most 180 days ahead. Users type
 * a local Europe/Sofia date and time; these turn it into that ISO string.
 */
import { sofiaOffsetMinutes } from "@hp1/shared";

const TZ = "Europe/Sofia";
export const QUORUM_MAX_AHEAD_DAYS = 180;
const DAY_MS = 86_400_000;

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** Bulgarian error for a proposed slot, or null when the server will accept the time. */
export function quorumSlotTimeError(iso: string | null, now: Date = new Date()): string | null {
  if (!iso) return "Избери дата и час.";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "Избери дата и час.";
  if (t <= now.getTime()) return "Часът трябва да е в бъдещето.";
  if (t > now.getTime() + QUORUM_MAX_AHEAD_DAYS * DAY_MS) return `Най-много ${QUORUM_MAX_AHEAD_DAYS} дни напред.`;
  return null;
}

/** "YYYY-MM-DD" of today in Sofia, for the date input's `min`. */
export function sofiaToday(now: Date = new Date()): string {
  const local = new Date(now.getTime() + sofiaOffsetMinutes(now) * 60_000);
  return `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}`;
}

/** "YYYY-MM-DD" in Sofia, `days` after now, for the date input's `max`. */
export function sofiaDatePlusDays(days: number, now: Date = new Date()): string {
  return sofiaToday(new Date(now.getTime() + days * DAY_MS));
}

/** "пт, 28 ноем." style label for a slot, in Sofia time. */
export function slotDayLabel(iso: string): string {
  return new Intl.DateTimeFormat("bg-BG", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(
    new Date(iso),
  );
}
