import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent, waitFor, cleanup, render, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { renderWithClient, wrapperFor, createTestQueryClient } from '../../test/queryTestUtils';
import { stubMatchMedia } from '../../test/matchMedia';
import { modKey } from '../../lib/keyboardMap';

const sb = vi.hoisted(() => ({ current: null }));
vi.mock('../../lib/supabase', async () => {
  const { mockSupabase } = await import('../../test/supabaseMock');
  sb.current = mockSupabase();
  return { supabase: sb.current.client };
});
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', email: 'me@example.com' }, logout: () => {} }) }));
vi.mock('../../context/ThemeContext', () => ({ useTheme: () => ({ theme: 'dark', resolvedTheme: 'dark', setTheme: () => {} }) }));

import ShortcutsModal from '../../components/ShortcutsModal';
import NotificationCenter from '../../components/NotificationCenter';
import AppLayout from './AppLayout';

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
afterEach(() => {
  cleanup();
  root.remove();
  vi.restoreAllMocks();
});

describe('ShortcutsModal', () => {
  it('opens shortcuts as a dialog and closes on Escape', () => {
    const onClose = vi.fn();
    render(<ShortcutsModal open onClose={onClose} />, { container: root });
    const dialog = screen.getByRole('dialog', { name: 'Keyboard shortcuts' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByText('Keyboard shortcuts help')).toBeInTheDocument();
    expect(dialog.querySelectorAll('kbd').length).toBeGreaterThan(5);
    // A real modal: the page behind is inert and focus is inside the dialog.
    expect(root.hasAttribute('inert')).toBe(true);
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(within(dialog).getByRole('button', { name: 'Close' }).querySelector('svg')).not.toBeNull();
    fireEvent.keyDown(document.activeElement, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders nothing when closed', () => {
    render(<ShortcutsModal open={false} onClose={() => {}} />, { container: root });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('NotificationCenter', () => {
  const mount = () => render(<MemoryRouter><NotificationCenter /></MemoryRouter>, { container: root, wrapper: wrapperFor(createTestQueryClient()) });

  it('announces the unread count in the bell label', async () => {
    mount();
    expect(await screen.findByRole('button', { name: 'Notifications, 3 unread' })).toHaveAttribute('aria-haspopup', 'dialog');
  });

  it('opens as a dialog and closes on Escape with focus back on the bell', async () => {
    mount();
    const bell = await screen.findByRole('button', { name: 'Notifications, 3 unread' });
    bell.focus();
    fireEvent.click(bell);
    const dialog = screen.getByRole('dialog', { name: 'Notifications' });
    expect(await within(dialog).findByText('Reminder')).toBeInTheDocument();
    expect(root.hasAttribute('inert')).toBe(true);
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(bell.querySelector('svg')).not.toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Mark all read' })).toBeInTheDocument();
    fireEvent.keyDown(document.activeElement, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(bell));
  });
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

  it.each(['/', '/objects'])('leaves Ctrl+K to the dashboard palette on %s', async (path) => {
    mountShell(path);
    fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true });
    expect(screen.queryByRole('dialog', { name: 'Command palette' })).toBeNull();
    await screen.findByRole('button', { name: /^Notifications/ });
  });

  it.each([
    [{ key: 'n', ctrlKey: true }, '/objects/new'],
    [{ key: 'Q', ctrlKey: true, shiftKey: true }, '/quick'],
    [{ key: 'S', ctrlKey: true, shiftKey: true }, '/search'],
  ])('%o goes to %s', async (keys, to) => {
    mountShell();
    const notes = screen.getByRole('textbox', { name: 'Notes' });
    notes.focus();
    fireEvent.keyDown(notes, keys);
    expect(screen.getByTestId('where')).toHaveTextContent(to);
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
