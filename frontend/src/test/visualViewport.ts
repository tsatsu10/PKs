/**
 * Stub window.visualViewport (jsdom has none) and window.innerHeight. `resize(h)` changes the
 * viewport height and fires its resize listeners, as an on-screen keyboard opening would;
 * `zoom(s)` pinch-zooms to scale `s` (the viewport shows 1/s of the height). Call `restore()` in afterEach.
 */
export function stubVisualViewport(height: number, innerHeight = 812) {
  const listeners = new Set<() => void>();
  const viewport = {
    height,
    scale: 1,
    addEventListener: (_type: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_type: string, fn: () => void) => listeners.delete(fn),
  };
  const before = { viewport: Object.getOwnPropertyDescriptor(window, 'visualViewport'), inner: window.innerHeight };
  Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport });
  Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: innerHeight });
  return {
    resize(h: number) {
      viewport.height = h;
      listeners.forEach((fn) => fn());
    },
    zoom(scale: number) {
      viewport.height = (viewport.height * viewport.scale) / scale;
      viewport.scale = scale;
      listeners.forEach((fn) => fn());
    },
    restore() {
      if (before.viewport) Object.defineProperty(window, 'visualViewport', before.viewport);
      else delete (window as { visualViewport?: unknown }).visualViewport;
      Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: before.inner });
    },
  };
}
