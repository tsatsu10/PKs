import { useMemo } from 'react';
import { useTrailheadCandidates } from '../data/dashboard';

/**
 * Home's Revisit card: the Spark trailheads (pinned, then recently updated objects), minus the
 * object Continue already offers and anything due soon (the Due card lists those).
 * @param {{ userId: string | null, resumeId?: string | null }} options
 */
export function useTrailheads({ userId, resumeId = null }) {
  const query = useTrailheadCandidates(userId);

  const sparks = useMemo(() => {
    const pending = new Set((query.data?.pending ?? []).filter((o) => o.due_at).map((o) => o.id));
    return (query.data?.spark ?? []).filter((o) => o.id !== resumeId && !pending.has(o.id));
  }, [query.data, resumeId]);

  return { query, sparks };
}
