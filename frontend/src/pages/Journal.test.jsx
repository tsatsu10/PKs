import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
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

const h = vi.hoisted(() => ({ entries: [], day: null, dueSoon: [], dueOn: [], dueArgs: null, changed: [], payloads: [] }));
const ok = (data) => ({ data, error: null, isPending: false, isSuccess: true, fetchStatus: 'idle', refetch: () => {} });
vi.mock('../data/journal', () => ({
  useJournalMonth: (_u, start, end) => ok(h.entries.filter((d) => d >= start && d <= end)),
  useJournalDay: (_u, date) => ok(date ? h.day : undefined),
  invalidateJournal: () => {},
}));
vi.mock('../data/dueSoon', () => ({
  useDueSoon: () => ok(h.dueSoon),
  useDueOn: (_u, from, to) => { h.dueArgs = [from, to]; return ok(h.dueOn); },
}));
vi.mock('../data/objects', () => ({
  DASHBOARD_PAGE_SIZE: 20,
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
  h.dueSoon = [];
  h.dueOn = [];
  h.dueArgs = null;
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

  it('lists everything due today however much is overdue, from the profile-timezone day', () => {
    // Home's Due card read (8 rows, overdue first) holds no row due today: Today must not use it.
    h.dueSoon = Array.from({ length: 8 }, (_, i) => ({ id: `od${i}`, title: `Overdue ${i}`, type: 'note', due_at: '2026-10-01T09:00:00Z' }));
    h.dueOn = [{ id: 'd1', title: 'Renew domain', type: 'note', due_at: '2026-10-13T17:00:00Z' }];
    renderPage();
    const due = screen.getByRole('region', { name: 'Due today' });
    expect(within(due).getAllByRole('link').map((a) => a.textContent)).toEqual(['Renew domain']);
    expect(within(due).getByText('17:00')).toBeInTheDocument();
    expect(h.dueArgs).toEqual(['2026-10-13T00:00:00.000Z', '2026-10-14T00:00:00.000Z']);
  });

  it('asks for what changed today, in the profile timezone', () => {
    h.changed = [{ id: 'c1', title: 'Phase 1 search', type: 'note' }];
    renderPage();
    const changed = screen.getByRole('region', { name: 'Changed today' });
    expect(within(changed).getByRole('link', { name: 'Phase 1 search' })).toHaveAttribute('href', '/objects/c1');
    expect(within(changed).queryByText(/Showing the first/)).not.toBeInTheDocument();
    expect(h.payloads.at(-1)).toMatchObject({
      date_from_f: '2026-10-13T00:00:00.000Z',
      date_to_f: '2026-10-13T23:59:59.999Z',
    });
  });

  it('says when Changed today shows only the first page, and links to All objects', () => {
    h.changed = Array.from({ length: 20 }, (_, i) => ({ id: `c${i}`, title: `Changed ${i}`, type: 'note' }));
    renderPage();
    const changed = screen.getByRole('region', { name: 'Changed today' });
    expect(within(changed).getByText('Showing the first 20')).toBeInTheDocument();
    expect(within(changed).getByRole('link', { name: 'All objects' })).toHaveAttribute('href', '/objects');
  });

  it('Today waits for the discard answer before moving the strip', () => {
    renderPage();
    fireEvent.click(within(strip()).getByRole('button', { name: 'Mon 12 October, has an entry' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Journal entry' }), { target: { value: 'Draft' } });
    fireEvent.click(screen.getByRole('button', { name: 'Previous 10 days' }));
    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Discard your changes?' })).getByRole('button', { name: 'Keep editing' }));
    expect(within(strip()).getAllByRole('button', { name: /^\w{3} \d+ \w+/ })[0]).toHaveAccessibleName('Sun 27 September');
    expect(screen.getByRole('heading', { level: 2, name: 'Monday, 12 October' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(within(strip()).getAllByRole('button', { name: /^\w{3} \d+ \w+/ })[0]).toHaveAccessibleName('Wed 7 October');
    expect(screen.getByRole('heading', { level: 2, name: 'Tuesday, 13 October' })).toBeInTheDocument();
  });

  it('the month grid steps across the year edge', () => {
    vi.setSystemTime(new Date('2026-12-15T10:00:00Z'));
    renderPage();
    fireEvent.click(screen.getByRole('radio', { name: 'Month' }));
    expect(screen.getByRole('group', { name: 'Calendar for December 2026' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    const jan = screen.getByRole('group', { name: 'Calendar for January 2027' });
    expect(within(jan).getAllByRole('button')).toHaveLength(31);
    expect(within(jan).getAllByRole('button')[0]).toHaveAccessibleName('Fri 1 January');
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(screen.getByRole('group', { name: 'Calendar for December 2026' })).toBeInTheDocument();
  });
});

describe('Today side card on mobile', () => {
  it('its links are 44 px tall, and the list links keep their ellipsis', () => {
    // jsdom applies no CSS: check the rules in the 768 px block.
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'Journal.css'), 'utf8');
    const mobile = css.match(/@media \(max-width: 768px\) \{([\s\S]*?)\n\}/)?.[1] ?? '';
    const listLink = mobile.match(/\.today-side-list a\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(listLink).toMatch(/line-height:\s*var\(--pks-size-touch-target\)/);
    expect(listLink).not.toMatch(/display:\s*(inline-)?flex/);
    const more = mobile.match(/\.today-side-more a\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(more).toMatch(/display:\s*inline-flex/);
    expect(more).toMatch(/align-items:\s*center/);
    expect(more).toMatch(/min-height:\s*var\(--pks-size-touch-target\)/);
  });
});
