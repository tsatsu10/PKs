import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';

vi.mock('./supabase', () => ({ supabase: {} }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
const h = vi.hoisted(() => ({ total: 0 as number | undefined, domains: [] as unknown[] | undefined }));
vi.mock('../data/dashboard', () => ({ useDashboardStats: () => ({ data: h.total === undefined ? undefined : { total: h.total } }) }));
vi.mock('../data/taxonomy', () => ({ useDomains: () => ({ data: h.domains }) }));

import { markOnboarding, useOnboardingProgress } from './onboardingProgress';

beforeEach(() => {
  localStorage.clear();
  h.total = 0;
  h.domains = [];
});

describe('onboarding progress', () => {
  it('capture from the object total, organise from domains, prompt from this device', () => {
    const { result, rerender } = renderHook(() => useOnboardingProgress());
    expect(result.current).toEqual({ capture: false, organise: false, prompt: false, ready: true });
    h.total = 2;
    h.domains = [{ id: 'd1', name: 'Work' }];
    rerender();
    expect(result.current).toEqual({ capture: true, organise: true, prompt: false, ready: true });
    act(() => markOnboarding('prompt'));
    expect(result.current.prompt).toBe(true);
    expect(localStorage.getItem('pks-onboarding-prompt')).toBe('true');
  });

  it('is not ready until both the object count and the domains have loaded', () => {
    h.total = undefined;
    const { result, rerender } = renderHook(() => useOnboardingProgress());
    expect(result.current.ready).toBe(false);
    h.total = 0;
    h.domains = undefined;
    rerender();
    expect(result.current.ready).toBe(false);
    h.domains = [];
    rerender();
    expect(result.current.ready).toBe(true);
  });
});
