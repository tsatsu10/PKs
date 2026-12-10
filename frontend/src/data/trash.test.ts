import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { createTestQueryClient, wrapperFor } from '../test/queryTestUtils';

const sb = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('../test/supabaseMock').mockSupabase> }));
vi.mock('../lib/supabase', async () => {
  const { mockSupabase } = await import('../test/supabaseMock');
  sb.current = mockSupabase();
  return { supabase: sb.current.client };
});

import { useTrashList, useTrashCount, setTrashed, emptyTrash } from './trash';

beforeEach(() => { sb.current!.calls.length = 0; });

describe('trash data', () => {
  it('lists trashed objects newest-deleted first', async () => {
    sb.current!.respond = () => ({ data: [], error: null });
    const { result } = renderHook(() => useTrashList('u1'), { wrapper: wrapperFor(createTestQueryClient()) });
    await waitFor(() => expect(result.current.query.isSuccess).toBe(true));
    const call = sb.current!.calls.find((c) => c.table === 'knowledge_objects')!;
    expect(call.ops).toContainEqual(['not', ['deleted_at', 'is', null]]);
    expect(call.ops).toContainEqual(['order', ['deleted_at', { ascending: false }]]);
    expect(call.ops).toContainEqual(['order', ['id', { ascending: false }]]);
  });

  it('counts trashed objects (head only)', async () => {
    sb.current!.respond = () => ({ data: null, error: null, count: 3 });
    const { result } = renderHook(() => useTrashCount('u1'), { wrapper: wrapperFor(createTestQueryClient()) });
    await waitFor(() => expect(result.current.data).toBe(3));
    const call = sb.current!.calls.find((c) => c.table === 'knowledge_objects')!;
    expect(call.ops).toContainEqual(['select', ['id', { count: 'exact', head: true }]]);
    expect(call.ops).toContainEqual(['not', ['deleted_at', 'is', null]]);
  });

  it('setTrashed(false) clears deleted_at', async () => {
    sb.current!.respond = () => ({ data: [], error: null });
    await setTrashed(['a'], 'u1', false);
    const call = sb.current!.calls.find((c) => c.ops.some(([m]) => m === 'update'))!;
    expect(call.ops).toContainEqual(['update', [{ deleted_at: null }]]);
  });

  it('emptyTrash calls the RPC and returns its data', async () => {
    const data = { deleted: 2, files: [{ id: 'f', filename: 'a', storage_key: 'u1/f/a' }] };
    sb.current!.rpc.mockResolvedValueOnce({ data, error: null });
    await expect(emptyTrash()).resolves.toEqual(data);
    expect(sb.current!.rpc).toHaveBeenCalledWith('empty_trash', undefined);
  });
});
