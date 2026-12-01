import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { createTestQueryClient, wrapperFor } from '../test/queryTestUtils';

const sb = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('../test/supabaseMock').mockSupabase> }));
vi.mock('../lib/supabase', async () => {
  const { mockSupabase } = await import('../test/supabaseMock');
  sb.current = mockSupabase();
  return { supabase: sb.current.client };
});

import { useDueSoon } from './dueSoon';

afterEach(() => { vi.useRealTimers(); });

describe('useDueSoon', () => {
  it('reads knowledge_objects soonest first, due within 7 days, live only, 8 at most', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-13T09:00:00Z'));
    const rows = [{ id: 'o1', title: 'A', type: 'note', due_at: '2026-10-13T17:00:00Z' }];
    sb.current!.respond = () => ({ data: rows, error: null });
    const client = createTestQueryClient();
    const { result } = renderHook(() => useDueSoon('u1'), { wrapper: wrapperFor(client) });
    await waitFor(() => expect(result.current.data).toEqual(rows));

    const call = sb.current!.calls.find((c) => c.table === 'knowledge_objects')!;
    expect(call.ops).toContainEqual(['eq', ['is_deleted', false]]);
    expect(call.ops).toContainEqual(['not', ['due_at', 'is', null]]);
    expect(call.ops).toContainEqual(['lte', ['due_at', '2026-10-20T09:00:00.000Z']]);
    expect(call.ops).toContainEqual(['order', ['due_at', { ascending: true }]]);
    expect(call.ops).toContainEqual(['limit', [8]]);
    expect(client.getQueryCache().find({ queryKey: ['objects', 'dueSoon'] })).toBeTruthy();
  });

  it('does not run without a user', () => {
    const before = sb.current!.calls.length;
    renderHook(() => useDueSoon(null), { wrapper: wrapperFor(createTestQueryClient()) });
    expect(sb.current!.calls.length).toBe(before);
  });
});
