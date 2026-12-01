import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { createTestQueryClient } from '../test/queryTestUtils';

vi.mock('../lib/supabase', async () => {
  const { mockSupabase } = await import('../test/supabaseMock');
  return { supabase: mockSupabase().client };
});
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'owner' } }) }));
vi.mock('../data/usePrefetchObject', () => ({ usePrefetchObject: () => () => ({}) }));
vi.mock('../data/taxonomy', () => ({ useTaxonomy: () => ({ domains: [], tags: [] }) }));

const search = vi.hoisted(() => ({ rows: [], seen: [] }));
vi.mock('../data/objects', () => ({
  useSearchResults: (applied) => {
    if (applied) search.seen.push(applied);
    return {
      data: applied ? { pages: [search.rows] } : undefined,
      isPending: false,
      isFetchingNextPage: false,
      hasNextPage: false,
      error: null,
      fetchNextPage: () => {},
      refetch: () => {},
    };
  },
}));

import Search from './Search';

const mount = (path) =>
  render(
    <QueryClientProvider client={createTestQueryClient()}>
      <MemoryRouter initialEntries={[path]}><Search /></MemoryRouter>
    </QueryClientProvider>,
  );

beforeEach(() => { search.rows = []; search.seen = []; });

describe('Search (Penpot board 12)', () => {
  it('shows the snippet with its matched word in a mark', () => {
    search.rows = [{ id: 'a', title: 'Notes', type: 'note', snippet: '…exact <b>ranking</b> first…', summary: 'Sum', updated_at: new Date().toISOString() }];
    mount('/search?q=ranking');
    const marks = document.querySelectorAll('mark');
    expect([...marks].map((m) => m.textContent)).toContain('ranking');
    expect(screen.queryByText('Sum')).toBeNull();
    expect(screen.getByText(/Note · updated/)).toBeInTheDocument();
    expect(screen.getByText('1 result')).toBeInTheDocument();
  });

  it('falls back to the summary when there is no snippet', () => {
    search.rows = [{ id: 'a', title: 'Notes', type: 'note', snippet: null, summary: 'Only a summary', updated_at: new Date().toISOString() }];
    mount('/search?q=notes');
    expect(screen.getByText('Only a summary')).toBeInTheDocument();
  });

  it('shows a Type filter as a removable chip', () => {
    mount('/search?q=a');
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'note' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(screen.getByText('Type: Note')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove filter Type: Note' }));
    expect(screen.queryByText('Type: Note')).toBeNull();
  });

  it('takes chips and the count from applied filters only', () => {
    search.rows = [{ id: 'a', title: 'Notes', type: 'note', snippet: null, summary: 'S', updated_at: new Date().toISOString() }];
    mount('/search?q=a');
    expect(screen.getByText('1 result')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'note' } });
    expect(screen.queryByText('Type: Note')).toBeNull();
    expect(search.seen.at(-1).type_filter).toBeNull();
    expect(screen.getByText('1 result')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(screen.getByText('Type: Note')).toBeInTheDocument();
    expect(search.seen.at(-1).type_filter).toBe('note');
  });

  it('asks for a query when there is none', () => {
    mount('/search');
    expect(screen.getByText('Search your objects')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Search results' })).toBeNull();
  });

  it('says nothing matched, with no "Clear filters" when no filter is applied', () => {
    mount('/search?q=zzz');
    expect(screen.getByText('No matches for “zzz”')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull();
  });

  it('offers "Clear filters" when an applied filter matches nothing, and it removes the filter', () => {
    mount('/search?q=zzz');
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'note' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(search.seen.at(-1).type_filter).toBe('note');
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(search.seen.at(-1)).toMatchObject({ type_filter: null, search_query: 'zzz' });
    expect(screen.queryByText('Type: Note')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull();
  });

  it("the panel's Clear clears the query too: field, results and empty state agree", () => {
    mount('/search?q=zzz');
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'note' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Filters' })).getByRole('button', { name: 'Clear' }));
    expect(screen.getByLabelText('Search', { exact: true })).toHaveValue('');
    expect(screen.queryByText('No matches for “zzz”')).toBeNull();
    expect(screen.getByText('Search your objects')).toBeInTheDocument();
    expect(search.seen.at(-1)).toMatchObject({ type_filter: null, search_query: null });
  });

  it('keeps the "Search" field and clears it with the clear button', () => {
    mount('/search?q=abc');
    const field = screen.getByLabelText('Search', { exact: true });
    expect(field).toHaveValue('abc');
    fireEvent.click(within(field.parentElement).getByRole('button', { name: 'Clear search' }));
    expect(field).toHaveValue('');
  });

  it('has the Tips card', () => {
    mount('/search?q=a');
    expect(screen.getByRole('heading', { name: 'Tips', level: 2 })).toBeInTheDocument();
  });
});
