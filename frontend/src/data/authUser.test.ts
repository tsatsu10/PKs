import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { createTestQueryClient, wrapperFor } from '../test/queryTestUtils';

const getSession = vi.hoisted(() => vi.fn());
vi.mock('../lib/supabase', () => ({ supabase: { auth: { getSession } } }));

import { useEmailConfirmed } from './authUser';

const sessionFor = (user: Record<string, unknown> | null) => ({ data: { session: user ? { user } : null }, error: null });

beforeEach(() => getSession.mockReset());

describe('useEmailConfirmed', () => {
  it('is true when the signed-in auth user has a confirmation time', async () => {
    getSession.mockResolvedValue(sessionFor({ id: 'u1', email_confirmed_at: '2026-10-02T10:00:00Z' }));
    const { result } = renderHook(() => useEmailConfirmed('u1'), { wrapper: wrapperFor(createTestQueryClient()) });
    await waitFor(() => expect(result.current).toBe(true));
  });

  it('is false when the email is unconfirmed', async () => {
    getSession.mockResolvedValue(sessionFor({ id: 'u1', email_confirmed_at: null }));
    const { result } = renderHook(() => useEmailConfirmed('u1'), { wrapper: wrapperFor(createTestQueryClient()) });
    await waitFor(() => expect(getSession).toHaveBeenCalled());
    expect(result.current).toBe(false);
  });

  it('ignores a session that belongs to someone else', async () => {
    getSession.mockResolvedValue(sessionFor({ id: 'other', email_confirmed_at: '2026-10-02T10:00:00Z' }));
    const { result } = renderHook(() => useEmailConfirmed('u1'), { wrapper: wrapperFor(createTestQueryClient()) });
    await waitFor(() => expect(getSession).toHaveBeenCalled());
    expect(result.current).toBe(false);
  });

  it('asks nothing without a user', () => {
    const { result } = renderHook(() => useEmailConfirmed(null), { wrapper: wrapperFor(createTestQueryClient()) });
    expect(result.current).toBe(false);
    expect(getSession).not.toHaveBeenCalled();
  });
});
