import { addDays, keyDate, longDate } from '../../lib/homeDates';

/** Labels for day keys (YYYY-MM-DD). A key is a calendar date, so it is formatted in UTC. */
const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...opts });
const weekdayFmt = fmt({ weekday: 'short' });
const monthNameFmt = fmt({ month: 'long' });
const monthFmt = fmt({ month: 'long', year: 'numeric' });

/** "Tue". */
export const weekdayShort = (key: string): string => weekdayFmt.format(keyDate(key));

/** "October". */
export const monthName = (key: string): string => monthNameFmt.format(keyDate(key));

/** "Tuesday, 13 October". */
export const dayLabel = (key: string): string => longDate(keyDate(key), 'UTC');

/** "October 2026". */
export const monthLabel = (key: string): string => monthFmt.format(keyDate(key));

/** `count` consecutive day keys from `start`. */
export const dayRange = (start: string, count: number): string[] =>
  Array.from({ length: count }, (_, i) => addDays(start, i));

/** Days in the month of `first` (YYYY-MM-01). */
export function daysInMonth(first: string): number {
  const [y, m] = first.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}
