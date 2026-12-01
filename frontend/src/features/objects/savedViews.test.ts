import { describe, it, expect, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useSavedViews } from './savedViews';

const KEY = 'pks-saved-filters';

beforeEach(() => localStorage.clear());

describe('useSavedViews', () => {
  it('reads the existing pks-saved-filters entries', () => {
    localStorage.setItem(KEY, JSON.stringify([{ id: 'a', name: 'N', filters: { searchQuery: 'x' } }]));
    const { result } = renderHook(() => useSavedViews());
    expect(result.current.views[0].filters.searchQuery).toBe('x');
  });

  it('is empty for a missing or malformed key', () => {
    localStorage.setItem(KEY, '{nope');
    expect(renderHook(() => useSavedViews()).result.current.views).toEqual([]);
  });

  it('saves and removes in the same shape, and every hook sees the change', () => {
    const a = renderHook(() => useSavedViews());
    const b = renderHook(() => useSavedViews());
    act(() => { a.result.current.save('Mine', { typeFilter: 'note' }); });
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    expect(stored).toEqual([{ id: expect.any(String), name: 'Mine', filters: { typeFilter: 'note' } }]);
    expect(b.result.current.views).toHaveLength(1);
    act(() => { b.result.current.remove(stored[0].id); });
    expect(a.result.current.views).toEqual([]);
    expect(localStorage.getItem(KEY)).toBe('[]');
  });
});
