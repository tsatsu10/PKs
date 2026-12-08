import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { createTestQueryClient } from '../test/queryTestUtils';
import { ToastProvider } from '../components/ui/Toaster';
import { axeViolations, axeWcagViolations } from '../test/axe';

const sb = vi.hoisted(() => ({ mock: null }));
vi.mock('../lib/supabase', async () => {
  const { mockSupabase } = await import('../test/supabaseMock');
  sb.mock = mockSupabase();
  return { supabase: sb.mock.client };
});
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', timezone: 'UTC' } }) }));
vi.mock('../features/shell/CrumbContext', () => ({ useSetCrumb: () => {} }));

const h = vi.hoisted(() => ({ entries: [], day: null, due: [], changed: [], payloads: [] }));
const ok = (data) => ({ data, error: null, isPending: false, isSuccess: true, fetchStatus: 'idle', refetch: () => {} });
vi.mock('../data/journal', () => ({
  useJournalMonth: (_u, start, end) => ok(h.entries.filter((d) => d >= start && d <= end)),
  useJournalDay: (_u, date) => ok(date ? h.day : undefined),
  invalidateJournal: () => {},
}));
vi.mock('../data/dueSoon', () => ({ useDueSoon: () => ok(h.due) }));
vi.mock('../data/objects', () => ({
  useObjectsPage: (payload) => { h.payloads.push(payload); return ok(h.changed); },
}));

import Journal from './Journal';

const RULES = [
  'aria-required-children', 'aria-required-parent', 'aria-allowed-role', 'aria-allowed-attr',
  'aria-prohibited-attr', 'aria-valid-attr-value', 'nested-interactive', 'button-name', 'list', 'listitem',
];

const renderPage = () => render(
  <QueryClientProvider client={createTestQueryClient()}>
    <ToastProvider><MemoryRouter initialEntries={['/today']}><Journal /></MemoryRouter></ToastProvider>
  </QueryClientProvider>,
);

const strip = () => screen.getByRole('group', { name: 'Days' });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-13T10:00:00Z'));
  h.entries = ['2026-10-12', '2026-10-02'];
  h.day = null;
  h.due = [];
  h.changed = [];
  h.payloads = [];
});
afterEach(() => vi.useRealTimers());

describe('Today (/today)', () => {
  it('has no structural ARIA violations', async () => {
    const { container } = renderPage();
    expect(await axeViolations(container, RULES)).toEqual([]);
    expect(await axeWcagViolations(container)).toEqual([]);
  });

  it('shows ten days around today and names the days with an entry', () => {
    renderPage();
    const days = within(strip()).getAllByRole('button', { name: /^\w{3} \d+ \w+/ });
    expect(days).toHaveLength(10);
    expect(days[0]).toHaveAccessibleName('Wed 7 October');
    expect(days[9]).toHaveAccessibleName('Fri 16 October');
    expect(within(strip()).getByRole('button', { name: 'Mon 12 October, has an entry' })).toBeInTheDocument();
    expect(within(strip()).getByRole('button', { name: 'Tue 13 October' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('heading', { level: 2, name: 'Tuesday, 13 October' })).toBeInTheDocument();
  });

  it('‹ shifts the strip back by ten days', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Previous 10 days' }));
    const days = within(strip()).getAllByRole('button', { name: /^\w{3} \d+ \w+/ });
    expect(days[0]).toHaveAccessibleName('Sun 27 September');
    expect(days[9]).toHaveAccessibleName('Tue 6 October');
    expect(within(strip()).getByRole('button', { name: 'Fri 2 October, has an entry' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next 10 days' }));
    expect(within(strip()).getAllByRole('button', { name: /^\w{3} \d+ \w+/ })[0]).toHaveAccessibleName('Wed 7 October');
    fireEvent.click(screen.getByRole('button', { name: 'Previous 10 days' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous 10 days' }));
    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    expect(within(strip()).getAllByRole('button', { name: /^\w{3} \d+ \w+/ })[0]).toHaveAccessibleName('Wed 7 October');
  });

  it('"Month" shows the month grid, and picking a day there opens it', () => {
    renderPage();
    expect(screen.queryByRole('group', { name: 'Calendar for October 2026' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Month' }));
    const grid = screen.getByRole('group', { name: 'Calendar for October 2026' });
    expect(within(grid).getAllByRole('button')).toHaveLength(31);
    fireEvent.click(within(grid).getByRole('button', { name: 'Fri 2 October, has an entry' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Friday, 2 October' })).toBeInTheDocument();
  });

  it('Save upserts the selected day’s entry', async () => {
    renderPage();
    fireEvent.change(screen.getByRole('textbox', { name: 'Journal entry' }), { target: { value: '  Plan the week  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.getByText('Entry saved')).toBeInTheDocument());
    const call = sb.mock.calls.find((c) => c.table === 'journal_entries');
    const [row, opts] = call.ops.find(([op]) => op === 'upsert')[1];
    expect(row).toMatchObject({ user_id: 'u1', entry_date: '2026-10-13', content: 'Plan the week' });
    expect(opts).toEqual({ onConflict: 'user_id,entry_date' });
  });

  it('asks before another day drops unsaved text', () => {
    renderPage();
    fireEvent.change(screen.getByRole('textbox', { name: 'Journal entry' }), { target: { value: 'Draft' } });
    fireEvent.click(within(strip()).getByRole('button', { name: 'Mon 12 October, has an entry' }));
    const confirm = screen.getByRole('dialog', { name: 'Discard your changes?' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Keep editing' }));
    expect(screen.getByRole('textbox', { name: 'Journal entry' })).toHaveValue('Draft');
    fireEvent.click(within(strip()).getByRole('button', { name: 'Mon 12 October, has an entry' }));
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Monday, 12 October' })).toBeInTheDocument();
  });

  it('lists what is due today and asks for what changed today, in the profile timezone', () => {
    h.due = [
      { id: 'd1', title: 'Renew domain', type: 'note', due_at: '2026-10-13T17:00:00Z' },
      { id: 'd2', title: 'Overdue report', type: 'report', due_at: '2026-10-10T09:00:00Z' },
      { id: 'd3', title: 'Next week', type: 'note', due_at: '2026-10-15T09:00:00Z' },
    ];
    h.changed = [{ id: 'c1', title: 'Phase 1 search', type: 'note' }];
    renderPage();
    const due = screen.getByRole('region', { name: 'Due today' });
    expect(within(due).getAllByRole('link').map((a) => a.textContent)).toEqual(['Renew domain']);
    expect(within(due).getByText('17:00')).toBeInTheDocument();
    const changed = screen.getByRole('region', { name: 'Changed today' });
    expect(within(changed).getByRole('link', { name: 'Phase 1 search' })).toHaveAttribute('href', '/objects/c1');
    expect(h.payloads.at(-1)).toMatchObject({
      date_from_f: '2026-10-13T00:00:00.000Z',
      date_to_f: '2026-10-13T23:59:59.999Z',
    });
  });
});
