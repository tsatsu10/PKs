import { useQuery } from '@tanstack/react-query';
import { db } from './client';
import { unwrap } from './unwrap';
import { qk } from './keys';
import { dayKey, dayStart, nextDayKey } from '../lib/homeDates';

export type DueSoonRow = { id: string; title: string; type: string; due_at: string };

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Home's Due card: live objects due within the next 7 days (overdue ones included), soonest
 * first, at most 8. Read directly: the search RPC orders by pinned, then updated.
 */
export function useDueSoon(userId: string | null) {
  return useQuery({
    queryKey: qk.objects.dueSoon(),
    queryFn: async () => (unwrap(await db.from('knowledge_objects')
      .select('id, title, type, due_at')
      .eq('user_id', userId as string)
      .eq('is_deleted', false)
      .not('due_at', 'is', null)
      .lte('due_at', new Date(Date.now() + WEEK_MS).toISOString())
      .order('due_at', { ascending: true })
      .limit(8)) ?? []) as DueSoonRow[],
    enabled: !!userId,
  });
}

/**
 * How many live objects are due today in `timeZone` (Home's "n due today"). A head-only count,
 * so it is right however many overdue rows fill the Due card.
 */
export function useDueTodayCount(userId: string | null, timeZone: string) {
  const today = dayKey(new Date(), timeZone);
  return useQuery({
    queryKey: qk.objects.dueTodayCount(today),
    queryFn: async () => {
      const { count, error } = await db.from('knowledge_objects')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId as string)
        .eq('is_deleted', false)
        .gte('due_at', dayStart(today, timeZone).toISOString())
        .lt('due_at', dayStart(nextDayKey(today), timeZone).toISOString());
      if (error) throw error;
      return count ?? 0;
    },
    enabled: !!userId,
  });
}

/**
 * Live objects due in [fromIso, toIso), soonest first: one day's due list (Today's side card),
 * whatever is overdue. A day's bounds come from `dayStart` in the profile timezone.
 */
export function useDueOn(userId: string | null, fromIso: string, toIso: string) {
  return useQuery({
    queryKey: qk.objects.dueOn(fromIso, toIso),
    queryFn: async () => (unwrap(await db.from('knowledge_objects')
      .select('id, title, type, due_at')
      .eq('user_id', userId as string)
      .eq('is_deleted', false)
      .gte('due_at', fromIso)
      .lt('due_at', toIso)
      .order('due_at', { ascending: true })) ?? []) as DueSoonRow[],
    enabled: !!userId,
  });
}
