import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { createTestQueryClient, wrapperFor } from '../test/queryTestUtils';

const sb = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('../test/supabaseMock').mockSupabase> }));
vi.mock('../lib/supabase', async () => {
  const { mockSupabase } = await import('../test/supabaseMock');
  sb.current = mockSupabase();
  return { supabase: sb.current.client };
});

import { useDueOn, useDueSoon, useDueTodayCount } from './dueSoon';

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

describe('useDueTodayCount', () => {
  it('counts (head only) live objects due between the start of today and tomorrow in the profile timezone', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    // 09:00 UTC on 13 Oct is 22:00 on 13 Oct in Auckland (NZDT, UTC+13).
    vi.setSystemTime(new Date('2026-10-13T09:00:00Z'));
    sb.current!.respond = () => ({ data: null, error: null, count: 2 });
    const client = createTestQueryClient();
    const { result } = renderHook(() => useDueTodayCount('u1', 'Pacific/Auckland'), { wrapper: wrapperFor(client) });
    await waitFor(() => expect(result.current.data).toBe(2));

    const call = sb.current!.calls.filter((c) => c.table === 'knowledge_objects').at(-1)!;
    expect(call.ops).toContainEqual(['select', ['id', { count: 'exact', head: true }]]);
    expect(call.ops).toContainEqual(['eq', ['is_deleted', false]]);
    expect(call.ops).toContainEqual(['gte', ['due_at', '2026-10-12T11:00:00.000Z']]);
    expect(call.ops).toContainEqual(['lt', ['due_at', '2026-10-13T11:00:00.000Z']]);
    expect(client.getQueryCache().find({ queryKey: ['objects', 'dueTodayCount', '2026-10-13'] })).toBeTruthy();
  });

  it('crosses a DST change correctly (Auckland, 27 Sep 2026 starts NZDT)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-09-26T13:00:00Z')); // 01:00 on 27 Sep, NZST
    sb.current!.respond = () => ({ data: null, error: null, count: 0 });
    const { result } = renderHook(() => useDueTodayCount('u1', 'Pacific/Auckland'), { wrapper: wrapperFor(createTestQueryClient()) });
    await waitFor(() => expect(result.current.data).toBe(0));
    const call = sb.current!.calls.filter((c) => c.table === 'knowledge_objects').at(-1)!;
    expect(call.ops).toContainEqual(['gte', ['due_at', '2026-09-26T12:00:00.000Z']]); // midnight NZST (+12)
    expect(call.ops).toContainEqual(['lt', ['due_at', '2026-09-27T11:00:00.000Z']]); // midnight NZDT (+13)
  });
});

describe('useDueOn', () => {
  it('reads live objects due within the given bounds, soonest first, with no row cap', async () => {
    const rows = [{ id: 'o1', title: 'A', type: 'note', due_at: '2026-10-13T17:00:00Z' }];
    sb.current!.respond = () => ({ data: rows, error: null });
    const client = createTestQueryClient();
    const from = '2026-10-12T11:00:00.000Z';
    const to = '2026-10-13T11:00:00.000Z';
    const { result } = renderHook(() => useDueOn('u1', from, to), { wrapper: wrapperFor(client) });
    await waitFor(() => expect(result.current.data).toEqual(rows));

    const call = sb.current!.calls.filter((c) => c.table === 'knowledge_objects').at(-1)!;
    expect(call.ops).toContainEqual(['eq', ['user_id', 'u1']]);
    expect(call.ops).toContainEqual(['eq', ['is_deleted', false]]);
    expect(call.ops).toContainEqual(['gte', ['due_at', from]]);
    expect(call.ops).toContainEqual(['lt', ['due_at', to]]);
    expect(call.ops).toContainEqual(['order', ['due_at', { ascending: true }]]);
    expect(call.ops.some(([op]) => op === 'limit')).toBe(false);
    expect(client.getQueryCache().find({ queryKey: ['objects', 'dueOn', from, to] })).toBeTruthy();
  });

  it('does not run without a user', () => {
    const before = sb.current!.calls.length;
    renderHook(() => useDueOn(null, 'a', 'b'), { wrapper: wrapperFor(createTestQueryClient()) });
    expect(sb.current!.calls.length).toBe(before);
  });
});
