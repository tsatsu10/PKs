import { TRASH_RETENTION_DAYS } from '../constants';

const DAY_MS = 86_400_000;

/** Whole days until a trashed object is purged (0 once due). */
export function daysUntilPurge(deletedAt: string, now: number = Date.now()): number {
  const left = Math.ceil((Date.parse(deletedAt) + TRASH_RETENTION_DAYS * DAY_MS - now) / DAY_MS);
  // Capped: a client clock behind the server must not promise more than the retention period.
  return Math.min(TRASH_RETENTION_DAYS, Math.max(0, left));
}

export function purgeLabel(days: number): string {
  if (days === 0) return 'Deletes today';
  return days === 1 ? 'Deletes in 1 day' : `Deletes in ${days} days`;
}
