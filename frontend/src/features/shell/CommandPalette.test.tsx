import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { onlineManager } from '@tanstack/react-query';
import { renderWithClient, createTestQueryClient } from '../../test/queryTestUtils';
import { stubMatchMedia } from '../../test/matchMedia';
import type { mockSupabase } from '../../test/supabaseMock';

const sb = vi.hoisted(() => ({ current: null as null | ReturnType<typeof mockSupabase> }));
vi.mock('../../lib/supabase', async () => {
  const { mockSupabase } = await import('../../test/supabaseMock');
  sb.current = mockSupabase();
  return { supabase: sb.current.client };
});
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', email: 'me@example.com' }, logout: () => {} }) }));
vi.mock('../../context/ThemeContext', () => ({ useTheme: () => ({ theme: 'dark', resolvedTheme: 'dark', setTheme: () => {} }) }));
// The bell has its own tests; here it only has to be there.
vi.mock('./NotificationCenter', () => ({ default: () => <button type="button">Notifications</button> }));

import AppLayout from './AppLayout';
import { qk } from '../../data/keys';
import { emptyPayload } from '../../data/payloads';
import { axeViolations } from '../../test/axe';

const now = new Date().toISOString();
const RANKED = [
  { id: 'o1', title: 'Ranking notes', type: 'note', updated_at: now },
  { id: 'o2', title: 'Rank by relevance', type: 'article', updated_at: now },
];
const RECENT = [{ id: 'r1', title: 'Saved on this device', type: 'note', updated_at: now }];

function Where() {
  const { pathname, search } = useLocation();
  return <output data-testid="where">{pathname + search}</output>;
}

let root: HTMLDivElement;
beforeEach(() => {
  root = document.createElement('div');
  root.id = 'root';
  document.body.appendChild(root);
  stubMatchMedia(() => false);
  sb.current!.rpc.mockClear();
  sb.current!.rpc.mockImplementation((name: string, args?: unknown) => {
    const q = (args as { search_query?: string | null } | undefined)?.search_query;
    if (name === 'search_knowledge_objects_with_snippets') {
      return Promise.resolve({ data: q && 'ranking'.startsWith(q) ? RANKED : [], error: null });
    }
    return Promise.resolve({ data: [], error: null });
  });
});
afterEach(() => {
  cleanup();
  root.remove();
  onlineManager.setOnline(true);
  vi.restoreAllMocks();
});

const mount = (path = '/', client = createTestQueryClient()) => {
  renderWithClient(
    <MemoryRouter initialEntries={[path]}>
      <AppLayout><p>Page</p><textarea aria-label="Notes" /></AppLayout>
      <Where />
    </MemoryRouter>,
    client,
  );
  return client;
};

const openPalette = () => {
  fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true });
  return screen.getByRole('combobox', { name: 'Search or run a command' });
};
const type = (input: HTMLElement, value: string) => fireEvent.change(input, { target: { value } });
const group = (name: string) => screen.queryByRole('group', { name });

describe('CommandPalette', () => {
  it('Ctrl+K from / opens it and a second press closes it; it also opens from a textarea', () => {
    mount('/');
    const input = openPalette();
    expect(screen.getByRole('dialog', { name: 'Command palette' })).toBeInTheDocument();
    expect(document.activeElement).toBe(input);
    fireEvent.keyDown(input, { key: 'k', ctrlKey: true });
    expect(screen.queryByRole('dialog', { name: 'Command palette' })).toBeNull();

    const notes = screen.getByRole('textbox', { name: 'Notes' });
    notes.focus();
    fireEvent.keyDown(notes, { key: 'k', ctrlKey: true });
    expect(screen.getByRole('dialog', { name: 'Command palette' })).toBeInTheDocument();
  });

  it('opens with one palette only on All objects', () => {
    mount('/objects');
    openPalette();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
  });

  it('shows Recent, Suggested and the tip for an empty query', async () => {
    const client = createTestQueryClient();
    client.setQueryData(qk.objects.page(emptyPayload(), 0), RECENT);
    mount('/settings', client);
    openPalette();
    expect(within(group('Recent')!).getByRole('option', { name: /Saved on this device/ })).toBeInTheDocument();
    const suggested = within(group('Suggested')!);
    for (const name of ['New object', 'Quick capture', 'Open today', 'Due soon']) expect(suggested.getByRole('option', { name })).toBeInTheDocument();
    expect(suggested.getAllByRole('option')).toHaveLength(4);
    expect(screen.getByText('Type > to show commands only')).toBeInTheDocument();
    expect(screen.getByText('↑↓ move · ↵ open · Esc close')).toBeInTheDocument();
    fireEvent.click(within(group('Suggested')!).getByRole('option', { name: /Due soon/ }));
    expect(screen.getByTestId('where')).toHaveTextContent('/objects?due=soon');
  });

  it('finds objects for "rank": ArrowDown moves the active option and Enter opens it', async () => {
    mount('/settings');
    const input = openPalette();
    type(input, 'rank');
    const objects = await screen.findByRole('group', { name: 'Objects' });
    const options = within(objects).getAllByRole('option');
    expect(options).toHaveLength(2);
    expect(options[0].querySelector('mark')).toHaveTextContent(/^Rank$/i);
    expect(input).toHaveAttribute('aria-activedescendant', options[0].id);
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(input).toHaveAttribute('aria-activedescendant', options[1].id);
    expect(options[1]).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByTestId('where')).toHaveTextContent('/objects/o2');
    expect(screen.queryByRole('dialog', { name: 'Command palette' })).toBeNull();
  });

  describe('while a new search is pending', () => {
    const O2 = RANKED[1];
    const O3 = { id: 'o3', title: 'Ranked lists', type: 'note', updated_at: now };
    let land!: (rows: unknown[]) => void;
    beforeEach(() => {
      sb.current!.rpc.mockImplementation((name: string, args?: unknown) => {
        const q = (args as { search_query?: string | null } | undefined)?.search_query;
        if (name !== 'search_knowledge_objects_with_snippets') return Promise.resolve({ data: [], error: null });
        if (q === 'rank') return new Promise((r) => { land = (rows) => r({ data: rows, error: null }); });
        return Promise.resolve({ data: q && 'ranking'.startsWith(q) ? RANKED : [], error: null });
      });
    });

    const arrowToO2WhilePending = async () => {
      mount('/settings');
      const input = openPalette();
      type(input, 'ran');
      await screen.findByRole('option', { name: /Rank by relevance/ });
      type(input, 'rank');
      await waitFor(() => expect(sb.current!.rpc).toHaveBeenCalledWith('search_knowledge_objects_with_snippets', expect.objectContaining({ search_query: 'rank' })));
      // The previous results stay while "rank" is pending: no flicker.
      const objects = screen.getByRole('group', { name: 'Objects' });
      const o2 = within(objects).getByRole('option', { name: /Rank by relevance/ });
      fireEvent.keyDown(input, { key: 'ArrowDown' });
      expect(input).toHaveAttribute('aria-activedescendant', o2.id);
      return input;
    };

    it('keeps the Objects group and keeps the active option on the same object when results land', async () => {
      const input = await arrowToO2WhilePending();
      land([O3, RANKED[0], O2]);
      await screen.findByRole('option', { name: /Ranked lists/ });
      const o2 = screen.getByRole('option', { name: /Rank by relevance/ });
      expect(input).toHaveAttribute('aria-activedescendant', o2.id);
      fireEvent.keyDown(input, { key: 'Enter' });
      expect(screen.getByTestId('where')).toHaveTextContent('/objects/o2');
    });

    it('falls back to the first option when the active object is gone from the new results', async () => {
      const input = await arrowToO2WhilePending();
      land([O3]);
      const o3 = await screen.findByRole('option', { name: /Ranked lists/ });
      expect(screen.queryByRole('option', { name: /Rank by relevance/ })).toBeNull();
      expect(input).toHaveAttribute('aria-activedescendant', o3.id);
    });
  });

  it('">set" shows only Commands, including Settings', async () => {
    mount('/settings');
    const input = openPalette();
    type(input, '>set');
    const commands = screen.getByRole('group', { name: 'Commands' });
    expect(within(commands).getByRole('option', { name: /^Settings/ })).toBeInTheDocument();
    expect(screen.getAllByRole('group')).toHaveLength(1);
    await new Promise((r) => setTimeout(r, 200));
    expect(group('Objects')).toBeNull();
    expect(sb.current!.rpc).not.toHaveBeenCalledWith('search_knowledge_objects_with_snippets', expect.anything());
  });

  it.each([['integrations', 'Integrations'], ['activity', 'Activity log']])('"%s" finds %s', (q, label) => {
    mount('/settings');
    const input = openPalette();
    type(input, q);
    const option = within(screen.getByRole('group', { name: 'Commands' })).getByRole('option', { name: new RegExp(`^${label}`) });
    fireEvent.click(option);
    expect(screen.getByTestId('where')).toHaveTextContent(label === 'Integrations' ? '/settings/integrations' : '/settings/activity');
  });

  it('no results: Create “zzz” is the default and Enter goes to /objects/new?title=zzz', async () => {
    mount('/settings');
    const input = openPalette();
    type(input, 'zzz');
    expect(await screen.findByText('No matches for “zzz”')).toBeInTheDocument();
    expect(screen.getByText('Check the spelling, or try fewer words.')).toBeInTheDocument();
    const options = screen.getAllByRole('option');
    expect(options[0]).toHaveTextContent('Create “zzz”');
    expect(options[1]).toHaveTextContent('Search everything for “zzz”');
    expect(options[2]).toHaveTextContent('Filter All objects by “zzz”');
    expect(input).toHaveAttribute('aria-activedescendant', options[0].id);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByTestId('where')).toHaveTextContent('/objects/new?title=zzz');
  });

  it.each([true, false])('"Filter All objects by" goes to /objects?q= (online: %s)', async (online) => {
    onlineManager.setOnline(online);
    mount('/settings');
    const input = openPalette();
    type(input, 'a&b');
    fireEvent.click(await screen.findByRole('option', { name: /Filter All objects by “a&b”/ }));
    expect(screen.getByTestId('where')).toHaveTextContent('/objects?q=a%26b');
  });

  it('"Search everything" goes to the Search page with the query', async () => {
    mount('/settings');
    const input = openPalette();
    type(input, 'zzz');
    fireEvent.click(await screen.findByRole('option', { name: /Search everything for “zzz”/ }));
    expect(screen.getByTestId('where')).toHaveTextContent('/search?q=zzz');
  });

  it('offline: the banner, Recent from the cache, no Objects group, and Create still offered', async () => {
    const client = createTestQueryClient();
    client.setQueryData(qk.objects.page(emptyPayload(), 0), RECENT);
    onlineManager.setOnline(false);
    mount('/settings', client);
    const input = openPalette();
    expect(screen.getByText("You're offline. Showing commands and recent objects saved on this device.")).toBeInTheDocument();
    expect(within(group('Recent')!).getByRole('option', { name: /Saved on this device/ })).toBeInTheDocument();
    type(input, 'rank');
    await new Promise((r) => setTimeout(r, 200));
    expect(group('Objects')).toBeNull();
    expect(screen.getByRole('option', { name: /Create “rank”/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Search everything/ })).toBeNull();
  });

  it('offline: a query that matches no command says search needs a connection, not "No matches"', async () => {
    onlineManager.setOnline(false);
    mount('/settings');
    const input = openPalette();
    type(input, 'zzzz');
    await new Promise((r) => setTimeout(r, 200));
    expect(screen.getByText('Search needs a connection. Showing commands only.')).toBeInTheDocument();
    expect(screen.queryByText(/No matches for/)).toBeNull();
    expect(screen.getByRole('option', { name: /Create / })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Filter All objects by / })).toBeInTheDocument();
  });

  it('closing it refocuses the opener', async () => {
    mount('/settings');
    const trigger = screen.getByRole('button', { name: 'Search or run a command…' });
    trigger.focus();
    fireEvent.click(trigger);
    const input = screen.getByRole('combobox', { name: 'Search or run a command' });
    expect(input).toHaveAttribute('aria-expanded', 'true');
    expect(input).toHaveAttribute('aria-controls', screen.getByRole('listbox').id);
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Command palette' })).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it('is a large sheet with no grabber at ≤ 768 px, opened from the Search circle', () => {
    stubMatchMedia((q) => q.includes('max-width: 768px'));
    mount('/');
    fireEvent.click(screen.getByRole('button', { name: 'Search or run a command' }));
    const dialog = screen.getByRole('dialog', { name: 'Command palette' });
    expect(dialog).toHaveClass('ui-sheet');
    expect(dialog).toHaveAttribute('data-detent', 'large');
    expect(within(dialog).queryByRole('button', { name: 'Resize sheet' })).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog', { name: 'Command palette' })).toBeNull();
  });

  it('has no axe structure violations, empty and with object results', async () => {
    const RULES = ['aria-required-children', 'aria-required-parent', 'nested-interactive', 'aria-valid-attr-value', 'aria-allowed-attr', 'aria-allowed-role', 'label', 'button-name', 'duplicate-id-aria'];
    const client = createTestQueryClient();
    client.setQueryData(qk.objects.page(emptyPayload(), 0), RECENT);
    mount('/settings', client);
    const input = openPalette();
    const dialog = screen.getByRole('dialog', { name: 'Command palette' });
    expect(await axeViolations(dialog, RULES)).toEqual([]);
    type(input, 'rank');
    await screen.findByRole('group', { name: 'Objects' });
    expect(await axeViolations(dialog, RULES)).toEqual([]);
  });
});
