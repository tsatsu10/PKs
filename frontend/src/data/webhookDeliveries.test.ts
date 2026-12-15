import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { createTestQueryClient, wrapperFor } from '../test/queryTestUtils';

const sb = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('../test/supabaseMock').mockSupabase> }));
vi.mock('../lib/supabase', async () => {
  const { mockSupabase } = await import('../test/supabaseMock');
  sb.current = mockSupabase();
  return { supabase: sb.current.client };
});

import { sendTestWebhook, useWebhookDeliveries } from './webhookDeliveries';

beforeEach(() => { sb.current!.calls.length = 0; sb.current!.rpc.mockReset(); });

describe('webhook deliveries data', () => {
  it('sendTestWebhook calls the rpc with the integration id', async () => {
    sb.current!.rpc.mockResolvedValue({ data: 'd1', error: null });
    await sendTestWebhook('i1');
    expect(sb.current!.rpc).toHaveBeenCalledWith('send_test_webhook', { p_integration_id: 'i1' });
  });

  it('sendTestWebhook rejects with the rpc error', async () => {
    const error = { code: '22023', message: 'Turn this webhook on to send a test.' };
    sb.current!.rpc.mockResolvedValue({ data: null, error });
    await expect(sendTestWebhook('i1')).rejects.toBe(error);
  });

  it('lists the 20 newest deliveries of the integration', async () => {
    sb.current!.respond = () => ({ data: [], error: null });
    const { result } = renderHook(() => useWebhookDeliveries('i1'), { wrapper: wrapperFor(createTestQueryClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const call = sb.current!.calls.find((c) => c.table === 'webhook_deliveries')!;
    expect(call.ops).toContainEqual(['eq', ['integration_id', 'i1']]);
    expect(call.ops).toContainEqual(['order', ['created_at', { ascending: false }]]);
    expect(call.ops).toContainEqual(['limit', [20]]);
    expect(String(call.ops.find(([m]) => m === 'select')![1][0])).toContain('next_attempt_at');
  });

  it('does not query without an id', () => {
    renderHook(() => useWebhookDeliveries(null), { wrapper: wrapperFor(createTestQueryClient()) });
    expect(sb.current!.calls.filter((c) => c.table === 'webhook_deliveries')).toHaveLength(0);
  });
});
