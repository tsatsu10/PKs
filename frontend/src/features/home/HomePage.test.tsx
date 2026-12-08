import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { createTestQueryClient } from '../../test/queryTestUtils';
import { stubMatchMedia } from '../../test/matchMedia';
import { axeWcagViolations } from '../../test/axe';

// CI has no .env: nothing here may load the real client. Every data hook Home reads is stubbed.
vi.mock('../../lib/supabase', () => ({ supabase: {} }));

type Q = { data: unknown; error: unknown; isPending: boolean; fetchStatus: 'idle' | 'fetching' | 'paused'; refetch: () => void };
const ok = (data: unknown): Q => ({ data, error: null, isPending: false, fetchStatus: 'idle', refetch: () => {} });
const pausedNoCache = (): Q => ({ data: undefined, error: null, isPending: true, fetchStatus: 'paused', refetch: () => {} });
const loadingQ = (): Q => ({ data: undefined, error: null, isPending: true, fetchStatus: 'fetching', refetch: () => {} });

const h = vi.hoisted(() => ({
  user: null as null | { id: string; displayName: string; timezone: string },
  q: {} as Record<string, unknown>,
  openCapture: () => {},
}));

vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: h.user }) }));
vi.mock('../capture/CaptureContext', () => ({ useCapture: () => ({ openCapture: h.openCapture }) }));
vi.mock('../../data/dashboard', async (orig) => ({
  ...(await orig<typeof import('../../data/dashboard')>()),
  useDashboardStats: () => h.q.stats,
  useDashboardActivity: () => h.q.activity,
  useResumeObject: () => h.q.resume,
  useTrailheadCandidates: () => h.q.trailheads,
}));
vi.mock('../../data/objects', async (orig) => ({
  ...(await orig<typeof import('../../data/objects')>()),
  useObjectsPage: () => h.q.page,
}));
vi.mock('../../data/journal', async (orig) => ({
  ...(await orig<typeof import('../../data/journal')>()),
  useJournalDay: () => h.q.journal,
}));
vi.mock('../../data/dueSoon', () => ({ useDueSoon: () => h.q.due, useDueTodayCount: () => h.q.dueToday }));
vi.mock('../../data/taxonomy', async (orig) => ({
  ...(await orig<typeof import('../../data/taxonomy')>()),
  useDomains: () => h.q.domains,
}));

import HomePage from './HomePage';

const NOW = '2026-10-13T09:00:00Z'; // a Tuesday; Africa/Accra is UTC+0
const obj = (id: string, title: string, extra: Record<string, unknown> = {}) => ({
  id, title, type: 'note', updated_at: '2026-10-13T08:00:00Z', is_pinned: false, ...extra,
});

function seed() {
  h.user = { id: 'u1', displayName: 'Ana Kwarteng', timezone: 'Africa/Accra' };
  h.q = {
    stats: ok({ total: 3 }),
    activity: ok({
      trendingTags: [{ id: 't1', name: 'search', count: 4 }],
      recentLinks: [{ id: 'l1', from_object_id: 'o1', to_object_id: 'o2', from_title: 'Phase 1 search', to_title: 'Contextual retrieval', created_at: '2026-10-13T08:00:00Z' }],
    }),
    resume: ok({ id: 'o1', title: 'Phase 1 search' }),
    trailheads: ok({ pending: [], spark: [obj('s1', 'Spark one'), obj('s2', 'Spark two')] }),
    page: ok([obj('o1', 'Phase 1 search', { is_pinned: true }), obj('o2', 'Contextual retrieval'), obj('o3', 'Weekly review', { is_pinned: true })]),
    journal: ok({ id: 'j1', content: 'Call with design agency\nDraft search notes\nThird line', entry_date: '2026-10-13' }),
    due: ok([]),
    dueToday: ok(0),
    domains: ok([{ id: 'd1', name: 'Work' }]),
  };
}

function mount() {
  return render(
    <QueryClientProvider client={createTestQueryClient()}>
      <MemoryRouter><HomePage /></MemoryRouter>
    </QueryClientProvider>,
  );
}

const card = (name: string) => screen.getByRole('region', { name });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(NOW));
  stubMatchMedia(() => false);
  localStorage.clear();
  seed();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  onlineManager.setOnline(true);
});

describe('HomePage', () => {
  it('greets by first name in the profile timezone, with the date and what is due today', () => {
    h.q.dueToday = ok(1);
    mount();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'Good morning, Ana' })).toBeInTheDocument();
    expect(screen.getByText('Tuesday, 13 October · 1 due today')).toBeInTheDocument();
  });

  it('"n due today" comes from its own count, not the 8 rows the Due card shows', () => {
    h.q.due = ok(Array.from({ length: 8 }, (_, i) => ({ id: `od${i}`, title: `Overdue ${i}`, type: 'note', due_at: `2026-10-0${i + 1}T10:00:00Z` })));
    h.q.dueToday = ok(2);
    mount();
    expect(within(card('Due')).getAllByText('Overdue')).toHaveLength(8);
    expect(screen.getByText('Tuesday, 13 October · 2 due today')).toBeInTheDocument();
  });

  it('greets without a name when the profile has none', () => {
    h.user = { id: 'u1', displayName: '', timezone: 'Africa/Accra' };
    mount();
    expect(screen.getByRole('heading', { level: 1, name: 'Good morning' })).toBeInTheDocument();
  });

  it('labels due items Overdue, Today (with the time) and Soon', () => {
    h.q.due = ok([
      { id: 'a', title: 'Send proposal', type: 'note', due_at: '2026-10-12T10:00:00Z' },
      { id: 'b', title: 'Review benchmarks', type: 'note', due_at: '2026-10-13T17:00:00Z' },
      { id: 'c', title: 'Prep notes', type: 'note', due_at: '2026-10-16T10:00:00Z' },
    ]);
    mount();
    const rows = within(card('Due')).getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(within(rows[0]).getByText('Overdue')).toBeInTheDocument();
    expect(within(rows[0]).getByText('Yesterday')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Today')).toBeInTheDocument();
    expect(within(rows[1]).getByText('17:00')).toBeInTheDocument();
    expect(within(rows[2]).getByText('Soon')).toBeInTheDocument();
    expect(within(rows[2]).getByText('Fri')).toBeInTheDocument();
    expect(within(rows[0]).getByRole('link', { name: /Send proposal/ })).toHaveAttribute('href', '/objects/a');
  });

  it('Recent shows the first rows, and Pinned only the pinned ones', () => {
    mount();
    const recent = card('Recent');
    expect(within(recent).getAllByRole('link', { name: /Phase 1 search|Contextual retrieval|Weekly review/ })).toHaveLength(3);
    fireEvent.click(within(recent).getByRole('radio', { name: 'Pinned' }));
    const titles = within(recent).getAllByRole('listitem').map((li) => li.querySelector('.ui-object-row-title')?.textContent);
    expect(titles).toEqual(['Phase 1 search', 'Weekly review']);
    expect(within(recent).getByRole('link', { name: 'See all' })).toHaveAttribute('href', '/objects');
  });

  it('with no objects, shows the first run hero, and "Capture something" opens capture', () => {
    const openCapture = vi.fn();
    h.openCapture = openCapture;
    h.q.stats = ok({ total: 0 });
    h.q.page = ok([]);
    mount();
    expect(screen.getByText('Capture your first thought')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Capture something/ }));
    expect(openCapture).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('link', { name: /Import notes/ })).toHaveAttribute('href', '/settings/data/import');
    expect(screen.queryByRole('region', { name: 'Recent' })).toBeNull();
  });

  it('offline with cached page data: Recent renders and nothing alerts', () => {
    onlineManager.setOnline(false);
    mount();
    expect(within(card('Recent')).getByText('Contextual retrieval')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('offline with no activity cache: only the Activity card says so', () => {
    onlineManager.setOnline(false);
    h.q.activity = pausedNoCache();
    mount();
    expect(within(card('Recent activity')).getByText('You’re offline')).toBeInTheDocument();
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(within(card('Recent')).getByText('Contextual retrieval')).toBeInTheDocument();
    expect(within(card('Continue')).getByRole('link', { name: /Open/ })).toHaveAttribute('href', '/objects/o1');
  });

  it('a trending tag chip links to the All objects tag filter; a link reads "Linked A → B"', () => {
    mount();
    const activity = card('Recent activity');
    expect(within(activity).getByRole('link', { name: 'search' })).toHaveAttribute('href', '/objects?tag=t1');
    expect(within(activity).getByText('Linked Phase 1 search → Contextual retrieval')).toBeInTheDocument();
  });

  it('Today shows the first two lines of the daily note', () => {
    mount();
    const today = card('Today');
    expect(within(today).getByText('Call with design agency')).toBeInTheDocument();
    expect(within(today).getByText('Draft search notes')).toBeInTheDocument();
    expect(within(today).queryByText('Third line')).toBeNull();
    expect(within(today).getByRole('link', { name: 'Open today →' })).toHaveAttribute('href', '/today');
  });

  it('Revisit: Later shows the next candidate', () => {
    mount();
    const revisit = card('Revisit');
    expect(within(revisit).getByText('Spark one')).toBeInTheDocument();
    expect(within(revisit).getByRole('link', { name: 'Open' })).toHaveAttribute('href', '/objects/s1');
    fireEvent.click(within(revisit).getByRole('button', { name: 'Later' }));
    expect(within(revisit).getByText('Spark two')).toBeInTheDocument();
    fireEvent.click(within(revisit).getByRole('button', { name: 'Later' }));
    expect(within(revisit).getByText('Nothing else to revisit.')).toBeInTheDocument();
  });

  it('Getting started can be dismissed and stays dismissed', () => {
    h.q.domains = ok([]);
    const { unmount } = mount();
    const steps = screen.getByRole('region', { name: 'Getting started' });
    expect(within(steps).getByText('1 of 3')).toBeInTheDocument();
    fireEvent.click(within(steps).getByRole('button', { name: 'Hide getting started' }));
    expect(screen.queryByRole('region', { name: 'Getting started' })).toBeNull();
    unmount();
    mount();
    expect(screen.queryByRole('region', { name: 'Getting started' })).toBeNull();
  });

  it('while the object count loads, shows a placeholder: no first-run hero, no empty widgets, no "0 of 3"', () => {
    h.q.stats = loadingQ();
    h.q.page = loadingQ();
    h.q.domains = loadingQ();
    const { rerender } = mount();
    expect(screen.getByRole('status', { name: 'Loading Home' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.queryByText('Capture your first thought')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Recent' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Due' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Getting started' })).toBeNull();
    expect(screen.queryByText(/0 of 3/)).toBeNull();

    // The count arrives as 0: the first-run hero, but the checklist waits for domains.
    h.q.stats = ok({ total: 0 });
    rerender(
      <QueryClientProvider client={createTestQueryClient()}>
        <MemoryRouter><HomePage /></MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.queryByRole('status', { name: 'Loading Home' })).toBeNull();
    expect(screen.getByText('Capture your first thought')).toBeInTheDocument();
    expect(screen.queryByText(/0 of 3/)).toBeNull();
  });

  it('offline with no cached count, Home still renders its cards (no endless placeholder)', () => {
    onlineManager.setOnline(false);
    h.q.stats = pausedNoCache();
    mount();
    expect(screen.queryByRole('status', { name: 'Loading Home' })).toBeNull();
    expect(card('Recent')).toBeInTheDocument();
  });

  it('at ≤ 768 px the avatar links to the You hub, on first run too; not on desktop', () => {
    const { unmount } = mount();
    expect(screen.queryByRole('link', { name: 'You' })).toBeNull();
    unmount();
    stubMatchMedia((q) => q.includes('max-width: 768px'));
    const normal = mount();
    const link = screen.getByRole('link', { name: 'You' });
    expect(link).toHaveAttribute('href', '/you');
    expect(link).not.toHaveAttribute('aria-label');
    normal.unmount();
    h.q.stats = ok({ total: 0 });
    mount();
    expect(screen.getByRole('link', { name: 'You' })).toHaveAttribute('href', '/you');
  });

  it('has no serious or critical axe issues, with data and on first run', async () => {
    h.q.due = ok([{ id: 'a', title: 'Send proposal', type: 'note', due_at: '2026-10-12T10:00:00Z' }]);
    const { container, unmount } = mount();
    expect(await axeWcagViolations(container)).toEqual([]);
    unmount();
    h.q.stats = ok({ total: 0 });
    const first = mount();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(await axeWcagViolations(first.container)).toEqual([]);
  }, 15_000);
});
