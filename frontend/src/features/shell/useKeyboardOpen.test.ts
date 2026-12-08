import { describe, it, expect, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { stubVisualViewport } from '../../test/visualViewport';
import { useHiddenForKeyboard, useKeyboardOpen } from './useKeyboardOpen';

let viewport: ReturnType<typeof stubVisualViewport> | null = null;
afterEach(() => {
  viewport?.restore();
  viewport = null;
});

describe('useKeyboardOpen', () => {
  it('is false when the visual viewport fills the window', () => {
    viewport = stubVisualViewport(812, 812);
    expect(renderHook(() => useKeyboardOpen()).result.current).toBe(false);
  });

  it('is true when the visual viewport is more than 150 px shorter (an on-screen keyboard)', () => {
    viewport = stubVisualViewport(400, 812);
    expect(renderHook(() => useKeyboardOpen()).result.current).toBe(true);
  });

  it('is false at exactly 150 px shorter', () => {
    viewport = stubVisualViewport(662, 812);
    expect(renderHook(() => useKeyboardOpen()).result.current).toBe(false);
  });

  it('follows the viewport as the keyboard opens and closes', () => {
    viewport = stubVisualViewport(812, 812);
    const { result } = renderHook(() => useKeyboardOpen());
    act(() => viewport!.resize(400));
    expect(result.current).toBe(true);
    act(() => viewport!.resize(812));
    expect(result.current).toBe(false);
  });

  it('is false while pinch-zoomed (the viewport shows less, but nothing covers it), and true for a keyboard while zoomed', () => {
    viewport = stubVisualViewport(812, 812);
    const { result } = renderHook(() => useKeyboardOpen());
    act(() => viewport!.zoom(2));
    expect(result.current).toBe(false);
    act(() => viewport!.resize(200)); // a 412 px keyboard at scale 2
    expect(result.current).toBe(true);
    act(() => viewport!.resize(406));
    expect(result.current).toBe(false);
  });

  it('is false without the visualViewport API', () => {
    expect(window.visualViewport ?? null).toBeNull();
    expect(renderHook(() => useKeyboardOpen()).result.current).toBe(false);
  });
});

describe('useHiddenForKeyboard', () => {
  it('hides for the keyboard, but not while a sheet it opened is up, nor until the keyboard goes after it closes', () => {
    viewport = stubVisualViewport(812, 812);
    const { result, rerender } = renderHook(({ held }) => useHiddenForKeyboard(held), { initialProps: { held: false } });
    expect(result.current).toBe(false);
    act(() => viewport!.resize(400));
    expect(result.current).toBe(true);
    act(() => viewport!.resize(812));
    rerender({ held: true });
    act(() => viewport!.resize(400));
    expect(result.current).toBe(false);
    // The sheet closes while the keyboard is still up: its trigger must stay to take focus back.
    rerender({ held: false });
    expect(result.current).toBe(false);
    act(() => viewport!.resize(812));
    expect(result.current).toBe(false);
    act(() => viewport!.resize(400));
    expect(result.current).toBe(true);
  });
});
