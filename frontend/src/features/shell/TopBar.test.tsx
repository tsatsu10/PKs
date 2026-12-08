import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen, within, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { stubMatchMedia } from '../../test/matchMedia';
import { CrumbProvider, useSetCrumb } from './CrumbContext';

// The bell has its own tests; here it only has to be there.
vi.mock('./NotificationCenter', () => ({ default: () => <button type="button">Notifications</button> }));

import TopBar from './TopBar';

function Titled({ title }: { title: string }) {
  useSetCrumb(title);
  return null;
}

const renderAt = (path: string, title?: string) => {
  const onOpenPalette = vi.fn();
  const onOpenShortcuts = vi.fn();
  render(
    <MemoryRouter initialEntries={[path]}>
      <CrumbProvider>
        <TopBar onOpenPalette={onOpenPalette} onOpenShortcuts={onOpenShortcuts} />
        {title && <Titled title={title} />}
      </CrumbProvider>
    </MemoryRouter>,
  );
  return { onOpenPalette, onOpenShortcuts };
};

beforeEach(() => stubMatchMedia(() => false));
afterEach(() => vi.restoreAllMocks());

describe('TopBar', () => {
  it('shows the route crumbs joined by " / "', () => {
    renderAt('/settings/ai');
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(crumbs).getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings');
    expect(within(crumbs).getByText('AI')).toHaveAttribute('aria-current', 'page');
    expect(crumbs.textContent).toBe('Settings/AI');
    expect([...crumbs.querySelectorAll('.breadcrumbs-sep')].map((s) => s.textContent)).toEqual(['/']);
  });

  it('a 200-character title is the current crumb, truncated with the full text in title', () => {
    const long = 'x'.repeat(200);
    renderAt('/objects/abc', long);
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' });
    const last = within(crumbs).getByText(long);
    expect(last).toHaveAttribute('aria-current', 'page');
    expect(last).toHaveAttribute('title', long);
    expect(last).toHaveClass('breadcrumbs-current');
    // The ellipsis comes from CSS, which jsdom doesn't apply: check the rules that make it.
    const css = readFileSync(join(__dirname, '..', '..', 'index.css'), 'utf8');
    const rule = css.match(/\.breadcrumbs-current\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(rule).toMatch(/text-overflow:\s*ellipsis/);
    expect(rule).toMatch(/min-width:\s*0/);
    expect(rule).not.toMatch(/max-width/);
    expect(css).toMatch(/\.breadcrumbs-item:last-child\s*\{[^}]*flex-shrink:\s*1/);
  });

  it('the search trigger opens the palette', () => {
    const { onOpenPalette } = renderAt('/');
    const trigger = screen.getByRole('button', { name: 'Search or run a command…' });
    expect(trigger).toHaveAttribute('aria-keyshortcuts', expect.stringMatching(/^(Control|Meta)\+K$/));
    fireEvent.click(trigger);
    expect(onOpenPalette).toHaveBeenCalledTimes(1);
  });

  it('has the bell and a help button named "Keyboard shortcuts"', () => {
    const { onOpenShortcuts } = renderAt('/');
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Keyboard shortcuts' }));
    expect(onOpenShortcuts).toHaveBeenCalledTimes(1);
  });
});
