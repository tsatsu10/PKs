import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { ReactNode } from 'react';
import { screen, cleanup, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { renderWithClient } from '../test/queryTestUtils';
import { stubMatchMedia } from '../test/matchMedia';
import { ToastProvider } from '../components/ui/Toaster';
import type { mockSupabase } from '../test/supabaseMock';
import { axeWcagViolations } from '../test/axe';

// The e2e axe routes /objects, /today and /notifications, plus /objects/new (with the real BlockNote
// editor), inside the real shell, in jsdom (serious and critical only; contrast and layout stay with Playwright).
const sb = vi.hoisted(() => ({ current: null as null | ReturnType<typeof mockSupabase> }));
vi.mock('../lib/supabase', async () => {
  const { mockSupabase } = await import('../test/supabaseMock');
  sb.current = mockSupabase();
  return { supabase: sb.current.client };
});
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', email: 'me@example.com' }, logout: () => {} }) }));
vi.mock('../context/ThemeContext', () => ({ useTheme: () => ({ theme: 'dark', resolvedTheme: 'dark', setTheme: () => {} }) }));
vi.mock('../lib/reportError', () => ({ reportError: vi.fn() }));

// jsdom has no IntersectionObserver (the stream rows observe their visibility).
vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });

import AppLayout from '../features/shell/AppLayout';
import AllObjectsPage from '../features/objects/AllObjectsPage';
import Notifications from './Notifications';
import Journal from './Journal';
import ObjectNew from './ObjectNew';

const now = new Date().toISOString();
const OBJECTS = [
  { id: 'o1', title: 'Axe smoke target', type: 'note', status: 'active', updated_at: now, created_at: now, due_at: now, current_version: 1, summary: 'A snippet', tags: [], domains: [] },
];
const NOTES = [
  { id: 'n1', type: 'object_created', title: 'Quick capture', body: 'New thought', read_at: null, related_type: 'knowledge_object', related_id: 'o1', created_at: now },
];

let root: HTMLDivElement;
beforeEach(() => {
  root = document.createElement('div');
  root.id = 'root';
  document.body.appendChild(root);
  Element.prototype.scrollIntoView = () => {};
  stubMatchMedia(() => false);
  sb.current!.respond = (call: { table: string }) =>
    ({ data: call.table === 'notifications' ? NOTES : call.table === 'knowledge_objects' ? OBJECTS : [], error: null, count: 1 });
  sb.current!.rpc.mockImplementation((name: string) =>
    Promise.resolve({ data: name === 'count_knowledge_objects' ? 1 : OBJECTS, error: null }));
});
afterEach(() => {
  cleanup();
  root.remove();
  vi.restoreAllMocks();
});

const mount = (path: string, page: ReactNode) => renderWithClient(
  <ToastProvider>
    <MemoryRouter initialEntries={[path]}>
      <AppLayout>{page}</AppLayout>
    </MemoryRouter>
  </ToastProvider>,
);
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 100)); });

describe('routes pass the e2e axe rules in jsdom', () => {
  it('/objects', async () => {
    mount('/objects', <AllObjectsPage />);
    await settle();
    expect(await screen.findAllByText('Axe smoke target')).not.toHaveLength(0);
    expect(await axeWcagViolations(document.body)).toEqual([]);
  }, 15_000); // axe over the whole list page, filter row and shell: ~3 s alone, more under full-suite load

  it('/today', async () => {
    mount('/today', <Journal />);
    await settle();
    expect(await screen.findByRole('textbox', { name: 'Journal entry' })).toBeInTheDocument();
    expect(await screen.findAllByRole('link', { name: 'Axe smoke target' })).toHaveLength(2); // due today and changed today
    expect(await axeWcagViolations(document.body)).toEqual([]);
  });

  it('/objects/new', async () => {
    mount('/objects/new', <ObjectNew />);
    await settle();
    // The real BlockNote editor: its contenteditable textbox carries the name.
    expect(await screen.findByRole('textbox', { name: 'Content' })).toBeInTheDocument();
    expect(await axeWcagViolations(document.body)).toEqual([]);
  }, 15_000);

  it('/notifications', async () => {
    mount('/notifications', <Notifications />);
    await settle();
    expect(await screen.findAllByText('New thought')).not.toHaveLength(0);
    expect(await axeWcagViolations(document.body)).toEqual([]);
  });
});
