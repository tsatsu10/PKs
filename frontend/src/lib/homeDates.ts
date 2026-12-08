/** Dates on Home, all in the profile timezone. */

const parts = (d: Date, tz: string, opts: Intl.DateTimeFormatOptions) =>
  Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, ...opts }).formatToParts(d).map((p) => [p.type, p.value]));

/** YYYY-MM-DD of `d` in `tz`. */
export function dayKey(d: Date, tz: string): string {
  const p = parts(d, tz, { year: 'numeric', month: '2-digit', day: '2-digit' });
  return `${p.year}-${p.month}-${p.day}`;
}

/** Whole days from `fromKey` to `toKey` (both YYYY-MM-DD). */
export function daysBetween(fromKey: string, toKey: string): number {
  return Math.round((Date.parse(`${toKey}T00:00:00Z`) - Date.parse(`${fromKey}T00:00:00Z`)) / 86_400_000);
}

/** The instant `tz`'s clock reads 00:00 on `key` (YYYY-MM-DD), DST-aware. */
export function dayStart(key: string, tz: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  const wall = Date.UTC(y, m - 1, d);
  // tz's offset at an instant: its wall clock there, read as UTC, minus the instant.
  const offsetAt = (t: number) => {
    const p = parts(new Date(t), tz, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - t;
  };
  let t = wall - offsetAt(wall);
  t = wall - offsetAt(t); // once more, in case a DST change lies between the guess and the answer
  return new Date(t);
}

/** `key` (YYYY-MM-DD) moved by `n` days. */
export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** The day after `key` (YYYY-MM-DD). */
export const nextDayKey = (key: string): string => addDays(key, 1);

/** A day key as a Date at noon UTC, to format with the 'UTC' zone. */
export const keyDate = (key: string): Date => new Date(`${key}T12:00:00Z`);

export function hourIn(d: Date, tz: string): number {
  return Number(parts(d, tz, { hour: '2-digit', hourCycle: 'h23' }).hour);
}

export function greetingFor(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 18) return 'Good afternoon';
  return 'Good evening';
}

/** "Tuesday, 13 October". */
export function longDate(d: Date, tz: string): string {
  const p = parts(d, tz, { weekday: 'long', day: 'numeric', month: 'long' });
  return `${p.weekday}, ${p.day} ${p.month}`;
}

/** "Tue 13 Oct". */
export function shortDate(d: Date, tz: string): string {
  const p = parts(d, tz, { weekday: 'short', day: 'numeric', month: 'short' });
  return `${p.weekday} ${p.day} ${p.month}`;
}

export function timeIn(d: Date, tz: string): string {
  const p = parts(d, tz, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return `${p.hour}:${p.minute}`;
}

export type DueStatus = { label: 'Overdue' | 'Today' | 'Soon'; tone: 'danger' | 'warning' | 'soon'; when: string };

/** The Due card's badge and time: "17:00" today, "Yesterday", a weekday within a week, else "13 Oct". */
export function dueStatus(dueAt: string, now: Date, tz: string): DueStatus {
  const due = new Date(dueAt);
  const diff = daysBetween(dayKey(now, tz), dayKey(due, tz));
  let when: string;
  if (diff === 0) when = timeIn(due, tz);
  else if (diff === -1) when = 'Yesterday';
  else if (Math.abs(diff) < 7) when = parts(due, tz, { weekday: 'short' }).weekday;
  else when = `${parts(due, tz, { day: 'numeric' }).day} ${parts(due, tz, { month: 'short' }).month}`;
  if (diff < 0) return { label: 'Overdue', tone: 'danger', when };
  if (diff === 0) return { label: 'Today', tone: 'warning', when };
  return { label: 'Soon', tone: 'soon', when };
}
