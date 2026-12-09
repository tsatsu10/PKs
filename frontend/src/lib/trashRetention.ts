import { TRASH_RETENTION_DAYS } from '../constants';

const DAY_MS = 86_400_000;

/** Whole days until a trashed object is purged (0 once due). */
export function daysUntilPurge(deletedAt: string, now: number = Date.now()): number {
  return Math.max(0, Math.ceil((Date.parse(deletedAt) + TRASH_RETENTION_DAYS * DAY_MS - now) / DAY_MS));
}

export function purgeLabel(days: number): string {
  if (days === 0) return 'Deletes today';
  return days === 1 ? 'Deletes in 1 day' : `Deletes in ${days} days`;
}
