/**
 * Client-side labels computed from `startsAt` in Europe/Sofia time. The server
 * stores only the timestamp; these replace the old stored dateLabel/timeBucket.
 */
const TZ = 'Europe/Sofia';

function sofiaParts(d: Date): { y: number; m: number; day: number; hour: number; weekday: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
    weekday: 'short',
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return {
    y: Number(get('year')),
    m: Number(get('month')),
    day: Number(get('day')),
    hour: Number(get('hour')),
    weekday: weekdays.indexOf(get('weekday')),
  };
}

function dayNumber(p: { y: number; m: number; day: number }): number {
  return Math.floor(Date.UTC(p.y, p.m - 1, p.day) / 86_400_000);
}

export type DateLabel = 'днес' | 'утре' | 'уикенда' | 'тази седмица' | 'по-късно' | 'минала';
export type TimeBucket = 'ранен вечер' | 'вечер' | 'късно' | 'през деня';

export function dateLabel(startsAt: string | Date, now: Date = new Date()): DateLabel {
  const s = sofiaParts(new Date(startsAt));
  const n = sofiaParts(now);
  const diff = dayNumber(s) - dayNumber(n);
  if (diff < 0) return 'минала';
  if (diff === 0) return 'днес';
  if (diff === 1) return 'утре';
  // Days until the coming Sunday (0 when today is Sunday).
  const toSunday = (7 - n.weekday) % 7;
  if (diff <= toSunday && (s.weekday === 6 || s.weekday === 0 || s.weekday === 5)) return 'уикенда';
  if (diff <= toSunday) return 'тази седмица';
  return 'по-късно';
}

export function timeBucket(startsAt: string | Date): TimeBucket {
  const { hour } = sofiaParts(new Date(startsAt));
  if (hour >= 17 && hour < 19) return 'ранен вечер';
  if (hour >= 19 && hour < 22) return 'вечер';
  if (hour >= 22 || hour < 4) return 'късно';
  return 'през деня';
}

/** "HH:mm" in Sofia time. */
export function sofiaTime(startsAt: string | Date): string {
  return new Intl.DateTimeFormat('bg-BG', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(
    new Date(startsAt),
  );
}

/** "YYYY-MM-DD" in Sofia time. */
export function sofiaDate(startsAt: string | Date): string {
  const p = sofiaParts(new Date(startsAt));
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

const offsetFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** Sofia's UTC offset in minutes at the given instant (120 in winter, 180 in summer). */
export function sofiaOffsetMinutes(at: Date): number {
  const parts = offsetFormatter.formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const wall = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
  return Math.round((wall - Math.floor(at.getTime() / 60_000) * 60_000) / 60_000);
}

/**
 * Turns a wall-clock date and time typed in Bulgaria into an ISO timestamp
 * with the correct Europe/Sofia offset (+02:00 in winter, +03:00 in summer),
 * whatever the device's timezone.
 *
 * `date` is "YYYY-MM-DD" (an <input type="date"> value), `time` is "HH:mm".
 * Returns null when either part is malformed. A time skipped by the spring
 * DST jump (03:00–03:59 on the last Sunday of March) resolves one hour later.
 */
export function sofiaLocalToIso(date: string, time: string): string | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  const t = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!d || !t) return null;
  const [y, mo, day, h, mi] = [Number(d[1]), Number(d[2]), Number(d[3]), Number(t[1]), Number(t[2])];
  if (mo < 1 || mo > 12 || day < 1 || day > 31 || h > 23 || mi > 59) return null;

  const wallAsUtc = Date.UTC(y, mo - 1, day, h, mi);
  const check = new Date(wallAsUtc);
  if (check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== day) return null; // e.g. 31 February

  // Guess with the offset at the wall time, then correct once for DST edges.
  let offset = sofiaOffsetMinutes(new Date(wallAsUtc));
  const second = sofiaOffsetMinutes(new Date(wallAsUtc - offset * 60_000));
  if (second !== offset) offset = second;
  const utcMs = wallAsUtc - offset * 60_000;

  // Express the instant in Sofia wall time with its real offset.
  const realOffset = sofiaOffsetMinutes(new Date(utcMs));
  const local = new Date(utcMs + realOffset * 60_000);
  const sign = realOffset >= 0 ? '+' : '-';
  const abs = Math.abs(realOffset);
  return (
    `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}` +
    `T${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}:00${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
  );
}

/** "YYYY-MM-DDTHH:mm" in Sofia time, for an <input type="datetime-local">. */
export function sofiaDateTimeInput(startsAt: string | Date): string {
  const at = new Date(startsAt);
  const local = new Date(at.getTime() + sofiaOffsetMinutes(at) * 60_000);
  return (
    `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}` +
    `T${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}`
  );
}

/** Inverse of sofiaDateTimeInput: a datetime-local value read as Sofia wall time. */
export function sofiaDateTimeInputToIso(value: string): string | null {
  const [date, time] = value.split('T');
  return date && time ? sofiaLocalToIso(date, time.slice(0, 5)) : null;
}
