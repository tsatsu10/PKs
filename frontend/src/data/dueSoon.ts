import { useQuery } from '@tanstack/react-query';
import { db } from './client';
import { unwrap } from './unwrap';
import { qk } from './keys';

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
