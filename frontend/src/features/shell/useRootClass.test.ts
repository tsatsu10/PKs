import { describe, it, expect, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useRootClass } from './useRootClass';

const html = document.documentElement;
afterEach(() => html.removeAttribute('class'));

describe('useRootClass', () => {
  it('puts the class on <html> while on, and takes it off when off or unmounted', () => {
    const { rerender, unmount } = renderHook(({ on }) => useRootClass('pks-x', on), { initialProps: { on: true } });
    expect(html).toHaveClass('pks-x');
    rerender({ on: false });
    expect(html).not.toHaveClass('pks-x');
    rerender({ on: true });
    expect(html).toHaveClass('pks-x');
    unmount();
    expect(html).not.toHaveClass('pks-x');
  });

  it('leaves other classes alone', () => {
    html.classList.add('other');
    const { unmount } = renderHook(() => useRootClass('pks-x', true));
    unmount();
    expect(html).toHaveClass('other');
  });
});
