import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { createTestQueryClient } from '../test/queryTestUtils';
import { ToastProvider } from '../components/ui/Toaster';
import { stubMatchMedia } from '../test/matchMedia';

vi.mock('../lib/supabase', async () => {
  const { mockSupabase } = await import('../test/supabaseMock');
  return { supabase: mockSupabase().client };
});
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'owner' } }) }));
vi.mock('../data/usePrefetchObject', () => ({ usePrefetchObject: () => () => ({}) }));
vi.mock('../data/taxonomy', () => ({ useTaxonomy: () => ({ domains: [], tags: [] }) }));

const search = vi.hoisted(() => ({ rows: [], hasNextPage: false }));
vi.mock('../data/objects', () => ({
  useSearchResults: (applied) => ({
    data: applied ? { pages: [search.rows] } : undefined,
    isPending: false,
    isFetchingNextPage: false,
    hasNextPage: search.hasNextPage,
    error: null,
    fetchNextPage: () => {},
    refetch: () => {},
  }),
}));

const pastes = vi.hoisted(() => ({ rows: [], loading: new Set(), failing: new Set(), missing: new Set(), refetch: () => {} }));
vi.mock('../data/pasteBin', () => ({
  usePasteList: () => ({ rows: pastes.rows, query: { isPending: false, error: null, refetch: () => {}, hasNextPage: false }, removeRow: () => {} }),
  usePasteItem: (id) => {
    const refetch = pastes.refetch;
    if (!id || pastes.loading.has(id)) return { data: undefined, isSuccess: false, error: null, refetch };
    if (pastes.failing.has(id)) return { data: undefined, isSuccess: false, error: { code: 'PGRST000', message: 'down' }, refetch };
    if (pastes.missing.has(id)) return { data: null, isSuccess: true, error: null, refetch };
    return { data: pastes.rows.find((p) => p.id === id) ?? null, isSuccess: true, error: null, refetch };
  },
  invalidatePasteBin: () => {},
}));

import Search from './Search';
import PasteBin from './PasteBin';

const wrap = (ui, entries = ['/']) =>
  render(
    <QueryClientProvider client={createTestQueryClient()}>
      <ToastProvider><MemoryRouter initialEntries={entries}>{ui}</MemoryRouter></ToastProvider>
    </QueryClientProvider>,
  );

const makeRows = (n) => Array.from({ length: n }, (_, i) => ({ id: `o${i + 1}`, title: `Result ${i + 1}`, type: 'note' }));

describe('Search (A10, M5)', () => {
  beforeEach(() => { search.rows = makeRows(200); search.hasNextPage = false; });

  it('has one h1', () => {
    wrap(<Search />, ['/search?q=res']);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('gives each result its position', () => {
    wrap(<Search />, ['/search?q=res']);
    const items = within(screen.getByRole('list', { name: 'Search results' })).getAllByRole('listitem');
    expect(items.length).toBeGreaterThan(0);
    expect(items.length).toBeLessThan(100);
    expect(items[0]).toHaveAttribute('aria-posinset', '1');
    expect(items[0]).toHaveAttribute('aria-setsize', '200');
  });

  it('says the total is unknown while more can load', () => {
    search.hasNextPage = true;
    wrap(<Search />, ['/search?q=res']);
    expect(within(screen.getByRole('list', { name: 'Search results' })).getAllByRole('listitem')[0]).toHaveAttribute('aria-setsize', '-1');
  });

  it('has no inner scroll box', () => {
    wrap(<Search />, ['/search?q=res']);
    const list = screen.getByRole('list', { name: 'Search results' });
    expect(list.style.maxHeight).toBe('');
    expect(list.style.overflow).toBe('');
  });
});

describe('PasteBin (A15, Snippets)', () => {
  beforeEach(() => {
    pastes.rows = [
      { id: 'p1', title: 'Snippet one', content: 'select 1;', updated_at: '2026-11-01T00:00:00Z' },
      { id: 'p2', title: 'Snippet two', content: 'b', updated_at: '2026-11-02T00:00:00Z' },
    ];
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    pastes.loading.clear();
    pastes.failing.clear();
    pastes.missing.clear();
    pastes.refetch = () => {};
    delete Element.prototype.scrollIntoView;
  });

  const row = (name) => screen.getByRole('button', { name: new RegExp(name) });
  const content = () => screen.getByLabelText('Snippet content');
  const discardDialog = () => screen.queryByRole('dialog', { name: 'Discard your changes?' });

  it('asks before dropping unsaved text on a row switch; Keep editing keeps the text and the selection', () => {
    wrap(<PasteBin />);
    fireEvent.click(row('Snippet one'));
    fireEvent.change(content(), { target: { value: 'edited' } });
    fireEvent.click(row('Snippet two'));
    fireEvent.click(within(discardDialog()).getByRole('button', { name: 'Keep editing' }));
    expect(discardDialog()).toBeNull();
    expect(content()).toHaveValue('edited');
    expect(row('Snippet one')).toHaveAttribute('aria-current', 'true');
    expect(row('Snippet two')).not.toHaveAttribute('aria-current');
  });

  it('Discard on a row switch opens the other snippet', () => {
    wrap(<PasteBin />);
    fireEvent.click(row('Snippet one'));
    fireEvent.change(content(), { target: { value: 'edited' } });
    fireEvent.click(row('Snippet two'));
    fireEvent.click(within(discardDialog()).getByRole('button', { name: 'Discard' }));
    expect(content()).toHaveValue('b');
    expect(row('Snippet two')).toHaveAttribute('aria-current', 'true');
  });

  it('asks before dropping unsaved text on "New snippet"; Keep editing keeps it, Discard starts a new one', () => {
    wrap(<PasteBin />);
    fireEvent.click(row('Snippet one'));
    fireEvent.change(screen.getByLabelText('Snippet title'), { target: { value: 'Renamed' } });
    fireEvent.click(screen.getByRole('button', { name: 'New snippet' }));
    fireEvent.click(within(discardDialog()).getByRole('button', { name: 'Keep editing' }));
    expect(screen.getByLabelText('Snippet title')).toHaveValue('Renamed');
    expect(row('Snippet one')).toHaveAttribute('aria-current', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'New snippet' }));
    fireEvent.click(within(discardDialog()).getByRole('button', { name: 'Discard' }));
    expect(screen.getByLabelText('Snippet title')).toHaveValue('');
    expect(content()).toHaveValue('');
    expect(row('Snippet one')).not.toHaveAttribute('aria-current');
  });

  it('switches without asking when nothing changed', () => {
    wrap(<PasteBin />);
    fireEvent.click(row('Snippet one'));
    fireEvent.click(row('Snippet two'));
    expect(discardDialog()).toBeNull();
    expect(content()).toHaveValue('b');
  });

  // Not the title field: focusing an input would raise the on-screen keyboard over the editor.
  it('on mobile, choosing a snippet scrolls to the editor and focuses it, not its title', async () => {
    stubMatchMedia(() => true);
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    wrap(<PasteBin />);
    fireEvent.click(row('Snippet one'));
    const editor = screen.getByRole('region', { name: 'Snippet' });
    await waitFor(() => expect(editor).toHaveFocus());
    expect(scrollIntoView).toHaveBeenCalled();
    expect(scrollIntoView.mock.contexts[0]).toBe(editor);
  });

  it('on mobile, New snippet moves to the editor without raising the keyboard; on desktop it focuses the title', async () => {
    stubMatchMedia(() => true);
    Element.prototype.scrollIntoView = vi.fn();
    const { unmount } = wrap(<PasteBin />);
    fireEvent.click(screen.getByRole('button', { name: 'New snippet' }));
    await waitFor(() => expect(screen.getByRole('region', { name: 'New snippet' })).toHaveFocus());
    unmount();
    stubMatchMedia(() => false);
    wrap(<PasteBin />);
    fireEvent.click(screen.getByRole('button', { name: 'New snippet' }));
    await waitFor(() => expect(screen.getByLabelText('Snippet title')).toHaveFocus());
  });

  it('on mobile, the editor still gets focus after Discard (not the row the dialog returns to)', async () => {
    stubMatchMedia(() => true);
    Element.prototype.scrollIntoView = vi.fn();
    wrap(<PasteBin />);
    fireEvent.click(row('Snippet one'));
    fireEvent.change(content(), { target: { value: 'edited' } });
    row('Snippet two').focus();
    fireEvent.click(row('Snippet two'));
    fireEvent.click(within(discardDialog()).getByRole('button', { name: 'Discard' }));
    const editor = screen.getByRole('region', { name: 'Snippet' });
    await waitFor(() => expect(editor).toHaveFocus());
    await new Promise((r) => setTimeout(r, 0));
    expect(editor).toHaveFocus();
  });

  it('on desktop, choosing a snippet leaves focus on the row', async () => {
    wrap(<PasteBin />);
    row('Snippet one').focus();
    fireEvent.click(row('Snippet one'));
    await new Promise((r) => setTimeout(r, 0));
    expect(row('Snippet one')).toHaveFocus();
  });

  it('a snippet that fails to load says so and can retry', () => {
    pastes.failing.add('p2');
    const refetch = vi.fn();
    pastes.refetch = refetch;
    wrap(<PasteBin />);
    fireEvent.click(row('Snippet two'));
    const alert = within(screen.getByRole('region', { name: 'Snippet' })).getByRole('alert');
    expect(alert).toHaveTextContent("Couldn't load the snippet");
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    expect(refetch).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('a snippet that no longer exists says so and starts a new one', () => {
    pastes.missing.add('p2');
    wrap(<PasteBin />);
    fireEvent.click(row('Snippet two'));
    expect(screen.getByText('This snippet no longer exists.')).toHaveAttribute('role', 'alert');
    expect(row('Snippet two')).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('region', { name: 'New snippet' })).toBeInTheDocument();
    expect(screen.getByLabelText('Snippet content')).not.toHaveAttribute('readonly');
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('clears the editor when switching snippets and keeps Save and Copy off until the new one loads', () => {
    pastes.loading.add('p2');
    wrap(<PasteBin />);
    fireEvent.click(screen.getByRole('button', { name: /Snippet one/ }));
    expect(screen.getByLabelText('Snippet content')).toHaveValue('select 1;');
    fireEvent.click(screen.getByRole('button', { name: /Snippet two/ }));
    expect(screen.getByLabelText('Snippet title')).toHaveValue('');
    expect(screen.getByLabelText('Snippet content')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Copy' })).toBeDisabled();
  });

  it('marks the selected snippet as current', () => {
    wrap(<PasteBin />);
    const one = screen.getByRole('button', { name: /Snippet one/ });
    const two = screen.getByRole('button', { name: /Snippet two/ });
    expect(one).not.toHaveAttribute('aria-current');
    fireEvent.click(one);
    expect(one).toHaveAttribute('aria-current', 'true');
    expect(two).not.toHaveAttribute('aria-current');
  });

  it('has one h1, a count and labelled editor fields', () => {
    wrap(<PasteBin />);
    expect(screen.getByRole('heading', { level: 1, name: 'Snippets' })).toBeInTheDocument();
    expect(screen.getByText('2 snippets')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New snippet' })).toBeInTheDocument();
    expect(screen.getByLabelText('Snippet title')).toBeInTheDocument();
    expect(screen.getByLabelText('Snippet content')).toBeInTheDocument();
  });

  it('Copy writes the snippet to the clipboard and says "Copied"', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', Object.create(navigator, { clipboard: { value: { writeText } } }));
    wrap(<PasteBin />);
    fireEvent.click(screen.getByRole('button', { name: /Snippet one/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(await screen.findByText('Copied')).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith('select 1;');
  });

  it('Copy without a clipboard says it failed', async () => {
    vi.stubGlobal('navigator', Object.create(navigator, { clipboard: { value: undefined } }));
    wrap(<PasteBin />);
    fireEvent.click(screen.getByRole('button', { name: /Snippet one/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(await screen.findByText('Copy failed')).toBeInTheDocument();
  });
});
