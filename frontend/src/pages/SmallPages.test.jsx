import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { createTestQueryClient } from '../test/queryTestUtils';
import { ToastProvider } from '../components/ui/Toaster';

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

const pastes = vi.hoisted(() => ({ rows: [], loading: new Set() }));
vi.mock('../data/pasteBin', () => ({
  usePasteList: () => ({ rows: pastes.rows, query: { isPending: false, error: null, refetch: () => {}, hasNextPage: false }, removeRow: () => {} }),
  usePasteItem: (id) => (pastes.loading.has(id) ? { data: undefined } : { data: pastes.rows.find((p) => p.id === id) ?? null }),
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
  afterEach(() => { vi.unstubAllGlobals(); pastes.loading.clear(); });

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
