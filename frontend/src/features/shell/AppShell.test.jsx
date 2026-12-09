import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent, cleanup, within, act, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { renderWithClient } from '../../test/queryTestUtils';
import { stubMatchMedia } from '../../test/matchMedia';
import { stubVisualViewport } from '../../test/visualViewport';
import { modKey } from '../../lib/keyboardMap';

const sb = vi.hoisted(() => ({ current: null }));
vi.mock('../../lib/supabase', async () => {
  const { mockSupabase } = await import('../../test/supabaseMock');
  sb.current = mockSupabase();
  return { supabase: sb.current.client };
});
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', email: 'me@example.com' }, logout: () => {} }) }));
vi.mock('../../context/ThemeContext', () => ({ useTheme: () => ({ theme: 'dark', resolvedTheme: 'dark', setTheme: () => {} }) }));
vi.mock('../../components/BlockNoteEditor', () => ({ default: () => <textarea aria-label="Content" /> }));

import AppLayout from './AppLayout';
import { useReplaceCaptureBar } from './MobileBarsContext';

let root;
beforeEach(() => {
  root = document.createElement('div');
  root.id = 'root';
  document.body.appendChild(root);
  stubMatchMedia(() => false);
  // jsdom has no scrollIntoView; the palette scrolls its highlighted row into view.
  Element.prototype.scrollIntoView = () => {};
  // The unread count is a head request; the list is a normal select.
  sb.current.respond = (call) => (call.ops.some(([m, a]) => m === 'select' && a[1]?.head)
    ? { data: null, error: null, count: 3 }
    : { data: [{ id: 'n1', title: 'Reminder', body: 'Review notes', created_at: new Date().toISOString(), read_at: null }], error: null });
});
let viewport = null;
afterEach(() => {
  cleanup();
  root.remove();
  viewport?.restore();
  viewport = null;
  vi.restoreAllMocks();
});

function Where() {
  const { pathname } = useLocation();
  return <output data-testid="where">{pathname}</output>;
}

const mountShell = (path = '/settings') => renderWithClient(
  <MemoryRouter initialEntries={[path]}>
    <AppLayout><p>Page</p><textarea aria-label="Notes" /></AppLayout>
    <Where />
  </MemoryRouter>,
);

describe('AppLayout', () => {
  it('has the sidebar, the top bar with crumbs, and the bell', async () => {
    mountShell('/settings/ai');
    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument();
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(crumbs).getByText('AI')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content');
    await screen.findByRole('button', { name: /^Notifications/ });
  });

  it('the top bar search opens the command palette', async () => {
    mountShell();
    const trigger = screen.getByRole('button', { name: 'Search or run a command…' });
    expect(trigger).toHaveAttribute('aria-keyshortcuts', modKey === '⌘' ? 'Meta+K' : 'Control+K');
    expect(trigger).toHaveTextContent(modKey);
    if (modKey !== '⌘') expect(document.body.textContent).not.toContain('⌘');
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: 'Command palette' })).toBeInTheDocument();
    await screen.findByRole('button', { name: /^Notifications/ });
  });

  it('keeps the global shortcuts: Ctrl+K toggles the palette, also while typing', async () => {
    mountShell();
    const notes = screen.getByRole('textbox', { name: 'Notes' });
    notes.focus();
    fireEvent.keyDown(notes, { key: 'k', ctrlKey: true });
    expect(screen.getByRole('dialog', { name: 'Command palette' })).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true });
    expect(screen.queryByRole('dialog', { name: 'Command palette' })).toBeNull();
    await screen.findByRole('button', { name: /^Notifications/ });
  });

  it.each([
    [{ key: 'n', ctrlKey: true }, '/objects/new'],
    [{ key: 'S', ctrlKey: true, shiftKey: true }, '/search'],
  ])('%o goes to %s', async (keys, to) => {
    mountShell();
    const notes = screen.getByRole('textbox', { name: 'Notes' });
    notes.focus();
    fireEvent.keyDown(notes, keys);
    expect(screen.getByTestId('where')).toHaveTextContent(to);
    await screen.findByRole('button', { name: /^Notifications/ });
  });

  it('Ctrl+Shift+Q opens the capture dialog once and stays on the page, also while typing', async () => {
    mountShell();
    const notes = screen.getByRole('textbox', { name: 'Notes' });
    notes.focus();
    fireEvent.keyDown(notes, { key: 'Q', ctrlKey: true, shiftKey: true });
    expect(screen.getAllByRole('dialog', { name: 'Quick capture' })).toHaveLength(1);
    expect(screen.getByTestId('where')).toHaveTextContent('/settings');
    await screen.findByRole('button', { name: /^Notifications/ });
  });

  it('the account menu "Keyboard shortcuts" opens the shortcuts', async () => {
    mountShell();
    fireEvent.click(screen.getByRole('button', { name: /me@example.com/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Keyboard shortcuts' }));
    expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument();
    await screen.findByRole('button', { name: /^Notifications/ });
  });

  it('? opens the shortcuts, but not while typing', async () => {
    mountShell();
    const notes = screen.getByRole('textbox', { name: 'Notes' });
    notes.focus();
    fireEvent.keyDown(notes, { key: '?' });
    expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).toBeNull();
    notes.blur();
    fireEvent.keyDown(document.body, { key: '?' });
    expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument();
    await screen.findByRole('button', { name: /^Notifications/ });
  });

  it('the help button opens the shortcuts', async () => {
    mountShell();
    fireEvent.click(screen.getByRole('button', { name: 'Keyboard shortcuts' }));
    expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument();
    await screen.findByRole('button', { name: /^Notifications/ });
  });

  it('remembers the collapsed sidebar in pks-sidebar-collapsed', async () => {
    localStorage.removeItem('pks-sidebar-collapsed');
    mountShell();
    fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    expect(localStorage.getItem('pks-sidebar-collapsed')).toBe('true');
    // Collapsed, the items keep their names.
    const nav = screen.getByRole('navigation', { name: 'Main navigation' });
    expect(within(nav).getByRole('link', { name: 'Settings' })).toHaveAttribute('aria-current', 'page');
    fireEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }));
    expect(localStorage.getItem('pks-sidebar-collapsed')).toBe('false');
    await screen.findByRole('button', { name: /^Notifications/ });
  });
});

describe('AppLayout (mobile)', () => {
  beforeEach(() => {
    stubMatchMedia((q) => q.includes('max-width: 768px'));
  });

  it('a tab root has the tab bar, the Search circle and the capture bar, and no sidebar, top bar or menu button', async () => {
    mountShell('/');
    expect(screen.getByRole('navigation', { name: 'Tabs' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Search or run a command' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Capture a thought…' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open menu' })).toBeNull();
    expect(screen.queryByRole('link', { name: /^Back to/ })).toBeNull();
    await screen.findByRole('link', { name: 'Alerts, 3 unread' });
  });

  it('the capture bar opens quick capture', async () => {
    mountShell('/objects');
    fireEvent.click(screen.getByRole('button', { name: 'Capture a thought…' }));
    expect(screen.getByRole('dialog', { name: 'Quick capture' })).toBeInTheDocument();
    await screen.findByRole('link', { name: 'Alerts, 3 unread' });
  });

  it('/objects/abc has no tab bar, capture bar or shell back pill (the object page has its own top bar)', () => {
    mountShell('/objects/abc');
    expect(screen.queryByRole('navigation', { name: 'Tabs' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Capture a thought…' })).toBeNull();
    expect(screen.queryByRole('link', { name: /^Back to/ })).toBeNull();
  });

  it('/objects/new keeps the shell back pill to All objects', () => {
    mountShell('/objects/new');
    expect(screen.getByRole('link', { name: 'Back to All objects' })).toHaveAttribute('href', '/objects');
  });

  it('a library page pushed from You goes back to You', () => {
    mountShell('/trash');
    expect(screen.getByRole('link', { name: 'Back to You' })).toHaveAttribute('href', '/you');
  });

  it('hides both bars while the on-screen keyboard is open', async () => {
    viewport = stubVisualViewport(812, 812);
    mountShell('/');
    expect(screen.getByRole('navigation', { name: 'Tabs' })).toBeInTheDocument();
    act(() => viewport.resize(400));
    expect(screen.queryByRole('navigation', { name: 'Tabs' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Capture a thought…' })).toBeNull();
    act(() => viewport.resize(812));
    expect(screen.getByRole('navigation', { name: 'Tabs' })).toBeInTheDocument();
    await screen.findByRole('link', { name: 'Alerts, 3 unread' });
  });

  it('typing in quick capture (keyboard up) still returns focus to the capture bar when it closes', async () => {
    viewport = stubVisualViewport(812, 812);
    mountShell('/');
    const bar = screen.getByRole('button', { name: 'Capture a thought…' });
    bar.focus();
    fireEvent.click(bar);
    const dialog = screen.getByRole('dialog', { name: 'Quick capture' });
    act(() => viewport.resize(400));
    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Quick capture' })).toBeNull());
    await waitFor(() => expect(bar).toHaveFocus());
    await screen.findByRole('link', { name: 'Alerts, 3 unread' });
  });

  it('typing in the palette from the Search circle (keyboard up) returns focus to the circle', async () => {
    viewport = stubVisualViewport(812, 812);
    mountShell('/');
    const search = screen.getByRole('button', { name: 'Search or run a command' });
    search.focus();
    fireEvent.click(search);
    const dialog = screen.getByRole('dialog', { name: 'Command palette' });
    act(() => viewport.resize(400));
    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Command palette' })).toBeNull());
    await waitFor(() => expect(search).toHaveFocus());
    await screen.findByRole('link', { name: 'Alerts, 3 unread' });
  });

  it('starts with the bars hidden when the keyboard is already open', () => {
    viewport = stubVisualViewport(400, 812);
    mountShell('/');
    expect(screen.queryByRole('navigation', { name: 'Tabs' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Capture a thought…' })).toBeNull();
  });

  // The page's bottom room (--mobile-nav-offset) follows these classes, not :has().
  it('says on <html> which bars show: both on a tab root, none on a pushed page or under the keyboard', async () => {
    const html = document.documentElement;
    viewport = stubVisualViewport(812, 812);
    const { unmount } = mountShell('/');
    expect(html).toHaveClass('pks-tabbar', 'pks-capturebar');
    act(() => viewport.resize(400));
    expect(html).not.toHaveClass('pks-tabbar');
    expect(html).not.toHaveClass('pks-capturebar');
    act(() => viewport.resize(812));
    expect(html).toHaveClass('pks-tabbar', 'pks-capturebar');
    await screen.findByRole('link', { name: 'Alerts, 3 unread' });
    unmount();
    expect(html).not.toHaveClass('pks-tabbar');
    mountShell('/settings');
    expect(html).not.toHaveClass('pks-tabbar');
    expect(html).not.toHaveClass('pks-capturebar');
  });

  it('a page bar that replaces the capture bar (M48 bulk select) keeps the tab bar', async () => {
    function Selecting() {
      useReplaceCaptureBar(true);
      return <p>Selecting</p>;
    }
    renderWithClient(
      <MemoryRouter initialEntries={['/objects']}>
        <AppLayout><Selecting /></AppLayout>
      </MemoryRouter>,
    );
    expect(screen.getByRole('navigation', { name: 'Tabs' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Capture a thought…' })).toBeNull();
    expect(document.documentElement).toHaveClass('pks-tabbar');
    expect(document.documentElement).not.toHaveClass('pks-capturebar');
    await screen.findByRole('link', { name: 'Alerts, 3 unread' });
  });
});
