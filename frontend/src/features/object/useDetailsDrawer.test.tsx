import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { DRAWER_QUERY, useDetailsDrawer } from './useDetailsDrawer';

/** A viewport whose width can cross 1280 px: matchMedia answers from `narrow` and fires change events. */
function resizableViewport(initiallyNarrow: boolean) {
  let narrow = initiallyNarrow;
  const listeners = new Set<(e: { matches: boolean }) => void>();
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
    get matches() { return query === DRAWER_QUERY && narrow; },
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: (_: string, cb: (e: { matches: boolean }) => void) => { listeners.add(cb); },
    removeEventListener: (_: string, cb: (e: { matches: boolean }) => void) => { listeners.delete(cb); },
    dispatchEvent: () => false,
  }) as unknown as MediaQueryList);
  return (next: boolean) => {
    narrow = next;
    act(() => { listeners.forEach((cb) => cb({ matches: next })); });
  };
}

const wrapper = ({ children }: { children: ReactNode }) => <MemoryRouter initialEntries={['/objects/o1']}>{children}</MemoryRouter>;

afterEach(() => { vi.restoreAllMocks(); });

describe('useDetailsDrawer', () => {
  it('openPanel sets ?panel= and opens the drawer below 1280 px', () => {
    resizableViewport(true);
    const { result } = renderHook(() => ({ d: useDetailsDrawer(), search: useLocation().search }), { wrapper });
    expect(result.current.d).toMatchObject({ drawer: true, open: false });
    act(() => { result.current.d.openPanel('properties'); });
    expect(result.current.d.open).toBe(true);
    expect(result.current.search).toBe('?panel=properties');
  });

  it('widening to 1280 px closes the drawer, so narrowing again does not reopen it', () => {
    const resize = resizableViewport(true);
    const { result } = renderHook(() => useDetailsDrawer(), { wrapper });
    act(() => { result.current.setOpen(true); });
    expect(result.current.open).toBe(true);
    resize(false);
    expect(result.current).toMatchObject({ drawer: false, open: false });
    resize(true);
    expect(result.current).toMatchObject({ drawer: true, open: false });
  });

  it('docked, openPanel only moves the tab', () => {
    resizableViewport(false);
    const { result } = renderHook(() => ({ d: useDetailsDrawer(), search: useLocation().search }), { wrapper });
    act(() => { result.current.d.openPanel('history'); });
    expect(result.current.d.open).toBe(false);
    expect(result.current.search).toBe('?panel=history');
  });
});
