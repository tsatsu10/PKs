import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { qk } from '../../data/keys';

const h = vi.hoisted(() => ({
  subs: [] as Array<{ userId: string; onInsert: () => void; unsubscribe: ReturnType<typeof vi.fn> }>,
}));
// notifications.ts imports the real client, which throws without VITE_SUPABASE_* (as in CI).
vi.mock('../../lib/supabase', async () => {
  const { mockSupabase } = await import('../../test/supabaseMock');
  return { supabase: mockSupabase().client };
});
vi.mock('../../data/notificationsRealtime', () => ({
  subscribeToNotifications: (userId: string, onInsert: () => void) => {
    const unsubscribe = vi.fn();
    h.subs.push({ userId, onInsert, unsubscribe });
    return unsubscribe;
  },
}));

import { useNotificationsRealtime } from './useNotificationsRealtime';

const client = new QueryClient();
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;

beforeEach(() => { h.subs.length = 0; vi.restoreAllMocks(); });

describe('useNotificationsRealtime', () => {
  it('invalidates notifications on each insert', () => {
    const spy = vi.spyOn(client, 'invalidateQueries');
    renderHook(({ id }) => useNotificationsRealtime(id), { wrapper, initialProps: { id: 'u1' as string | null } });
    h.subs[0].onInsert();
    expect(spy).toHaveBeenCalledWith({ queryKey: qk.notifications.all });
  });

  it('does not subscribe without a user, and unsubscribes when the user goes null', () => {
    const { rerender } = renderHook(({ id }) => useNotificationsRealtime(id), { wrapper, initialProps: { id: null as string | null } });
    expect(h.subs).toHaveLength(0);
    rerender({ id: 'u1' });
    expect(h.subs).toHaveLength(1);
    rerender({ id: null });
    expect(h.subs[0].unsubscribe).toHaveBeenCalledTimes(1);
    expect(h.subs).toHaveLength(1);
  });

  it('swaps the subscription when the user changes, and cleans up on unmount', () => {
    const { rerender, unmount } = renderHook(({ id }) => useNotificationsRealtime(id), { wrapper, initialProps: { id: 'u1' as string | null } });
    rerender({ id: 'u2' });
    expect(h.subs[0].unsubscribe).toHaveBeenCalledTimes(1);
    expect(h.subs[1].userId).toBe('u2');
    unmount();
    expect(h.subs[1].unsubscribe).toHaveBeenCalledTimes(1);
  });
});
