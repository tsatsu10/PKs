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
