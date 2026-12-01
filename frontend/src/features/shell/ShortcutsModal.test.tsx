import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { renderWithClient } from '../../test/queryTestUtils';
import { stubMatchMedia } from '../../test/matchMedia';
import { modKey } from '../../lib/keyboardMap';

vi.mock('../../lib/supabase', async () => {
  const { mockSupabase } = await import('../../test/supabaseMock');
  return { supabase: mockSupabase().client };
});
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', email: 'me@example.com' }, logout: () => {} }) }));
vi.mock('../../context/ThemeContext', () => ({ useTheme: () => ({ theme: 'dark', resolvedTheme: 'dark', setTheme: () => {} }) }));
vi.mock('./NotificationCenter', () => ({ default: () => <button type="button">Notifications</button> }));

import ShortcutsModal from './ShortcutsModal';
import AppLayout from './AppLayout';

let root: HTMLDivElement;
beforeEach(() => {
  root = document.createElement('div');
  root.id = 'root';
  document.body.appendChild(root);
  stubMatchMedia(() => false);
});
afterEach(() => {
  cleanup();
  root.remove();
  vi.restoreAllMocks();
});

describe('ShortcutsModal', () => {
  it('is a wide dialog with the Anywhere / In an object / Lists columns', () => {
    render(<ShortcutsModal open onClose={() => {}} />, { container: root });
    const dialog = screen.getByRole('dialog', { name: 'Keyboard shortcuts' });
    expect(dialog).toHaveClass('ui-dialog-panel--lg');
    expect(dialog).toHaveAccessibleDescription('Press ? any time (not while typing). Esc to close.');
    const headings = within(dialog).getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(headings).toEqual(['Anywhere', 'In an object', 'Lists']);
  });

  it('puts each key of a shortcut in its own Kbd', () => {
    render(<ShortcutsModal open onClose={() => {}} />, { container: root });
    const row = screen.getByText('Quick capture').closest('li')!;
    expect(Array.from(row.querySelectorAll('kbd')).map((k) => k.textContent)).toEqual([modKey, '⇧', 'Q']);
    const runPrompt = screen.getByText('Run prompt').closest('li')!;
    expect(within(screen.getByRole('region', { name: 'In an object' })).getByText('Run prompt')).toBeInTheDocument();
    expect(runPrompt.querySelectorAll('kbd')).toHaveLength(3);
  });

  it('has a scroll body a keyboard user can reach: focusable and named (axe scrollable-region-focusable, mobile)', () => {
    stubMatchMedia((q) => q.includes('max-width'));
    render(<ShortcutsModal open onClose={() => {}} />, { container: root });
    const body = document.querySelector('.ui-dialog-body') as HTMLElement;
    expect(body).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('region', { name: 'Keyboard shortcuts' })).toBe(body);
  });

  it('closes on Escape', () => {
    const onClose = vi.fn();
    render(<ShortcutsModal open onClose={onClose} />, { container: root });
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('? in a textarea does not open it; outside one it does', () => {
    renderWithClient(<MemoryRouter><AppLayout><textarea aria-label="Notes" /></AppLayout></MemoryRouter>);
    const notes = screen.getByRole('textbox', { name: 'Notes' });
    notes.focus();
    fireEvent.keyDown(notes, { key: '?' });
    expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).toBeNull();
    notes.blur();
    fireEvent.keyDown(document.body, { key: '?' });
    expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument();
  });
});
