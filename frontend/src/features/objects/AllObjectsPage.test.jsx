import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent, cleanup, act, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { renderWithClient } from '../../test/queryTestUtils';
import { stubMatchMedia } from '../../test/matchMedia';
import { ToastProvider } from '../../components/ui/Toaster';

// CI has no .env: the real client throws at import, so the data layer gets the chainable fake.
const sb = vi.hoisted(() => ({ current: null }));
vi.mock('../../lib/supabase', async () => {
  const { mockSupabase } = await import('../../test/supabaseMock');
  sb.current = mockSupabase();
  return { supabase: sb.current.client };
});
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', email: 'me@example.com' }, logout: () => {} }) }));
vi.mock('../../data/usePrefetchObject', () => ({ usePrefetchObject: () => () => ({}) }));
// jsdom has no IntersectionObserver (the list rows observe their visibility).
vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });

import AllObjectsPage from './AllObjectsPage';
import { MobileBarsProvider, useCaptureReplaced } from '../shell/MobileBarsContext';
import { SAVED_FILTERS_KEY } from './lib/dashboardUtils';

const now = new Date().toISOString();
const OBJECTS = [
  { id: 'o1', user_id: 'u1', title: 'Alpha note', type: 'note', status: 'active', updated_at: now, created_at: now, current_version: 1 },
  { id: 'o2', user_id: 'u1', title: 'Beta decision', type: 'decision', status: 'draft', updated_at: now, created_at: now, current_version: 2, due_at: now },
];

function Where() {
  const { pathname, search } = useLocation();
  return <output data-testid="where">{`${pathname}${search}`}</output>;
}

const mount = (path = '/objects') => renderWithClient(
  <ToastProvider>
    <MemoryRouter initialEntries={[path]}>
      <AllObjectsPage />
      <Where />
    </MemoryRouter>
  </ToastProvider>,
);
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 50)); });
const where = () => screen.getByTestId('where').textContent;
const searchCalls = () => sb.current.rpc.mock.calls.filter(([name]) => name.startsWith('search_knowledge_objects'));

beforeEach(() => {
  localStorage.clear();
  Element.prototype.scrollIntoView = () => {};
  stubMatchMedia(() => false);
  sb.current.rpc.mockReset();
  sb.current.rpc.mockImplementation((name) =>
    Promise.resolve({ data: name === 'count_knowledge_objects' ? 2 : name.startsWith('search_') ? OBJECTS : null, error: null }));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('AllObjectsPage', () => {
  it('is headed "All objects" with the object count', async () => {
    mount();
    expect(await screen.findByRole('heading', { level: 1, name: 'All objects' })).toBeInTheDocument();
    expect(await screen.findByText('2 objects')).toBeInTheDocument();
  });

  it('key 3 shows the table, key 2 the gallery', async () => {
    mount();
    await screen.findAllByText('Alpha note');
    fireEvent.keyDown(document, { key: '3' });
    const table = await screen.findByRole('table');
    const [check, ...headers] = within(table).getAllByRole('columnheader');
    expect(within(check).getByRole('checkbox', { name: 'Select all on this page' })).toBeInTheDocument();
    expect(headers.map((th) => th.textContent)).toEqual(['Title', 'Type', 'Status', 'Due', 'Updated']);
    expect(screen.getByRole('radio', { name: 'Table' })).toHaveAttribute('aria-checked', 'true');

    fireEvent.keyDown(document, { key: '2' });
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByRole('radio', { name: 'Gallery' })).toHaveAttribute('aria-checked', 'true');
    const gallery = screen.getByRole('list', { name: 'Knowledge objects' });
    expect((await within(gallery).findAllByRole('listitem'))[0].tagName).toBe('ARTICLE');
  });

  it('"Due soon" is a pressed chip after a click, and the URL says due=soon', async () => {
    mount();
    await screen.findAllByText('Alpha note');
    const chip = screen.getByRole('button', { name: 'Due soon' });
    expect(chip).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(chip);
    expect(screen.getByRole('button', { name: 'Due soon' })).toHaveAttribute('aria-pressed', 'true');
    expect(where()).toContain('due=soon');
  });

  it('removing the active chip "Type: Note" updates the URL', async () => {
    mount('/objects?type=note');
    fireEvent.click(await screen.findByRole('button', { name: 'Remove filter Type: Note' }));
    expect(where()).not.toContain('type=note');
    expect(screen.queryByRole('button', { name: 'Remove filter Type: Note' })).toBeNull();
  });

  it('?view=<id> applies that saved view\'s filters', async () => {
    localStorage.setItem(SAVED_FILTERS_KEY, JSON.stringify([{ id: 'v1', name: 'Decisions', filters: { typeFilter: 'decision' } }]));
    mount('/objects?view=v1');
    expect(await screen.findByRole('button', { name: 'Remove filter Type: Decision' })).toBeInTheDocument();
    await settle();
    expect(searchCalls().at(-1)[1]).toMatchObject({ type_filter: 'decision' });
  });

  it('selecting 2 rows shows the bar "2 selected"', async () => {
    mount();
    await screen.findAllByText('Alpha note');
    fireEvent.keyDown(document, { key: '3' });
    await screen.findByRole('table');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Alpha note' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Beta decision' }));
    expect(screen.getByRole('toolbar', { name: /Bulk actions/ })).toHaveTextContent('2 selected');
  });

  it('table rows carry no aria-selected (a plain <table>); the row checkbox says selected', async () => {
    mount();
    await screen.findAllByText('Alpha note');
    fireEvent.keyDown(document, { key: '3' });
    const table = await screen.findByRole('table');
    const box = screen.getByRole('checkbox', { name: 'Select Alpha note' });
    fireEvent.click(box);
    expect(box).toBeChecked();
    const row = box.closest('tr');
    within(table).getAllByRole('row').forEach((tr) => expect(tr).not.toHaveAttribute('aria-selected'));
    expect(row).toHaveAttribute('data-selected', 'true');
  });

  it('while the bulk bar shows, the page content gets room below it, so the bar never covers the pagination', async () => {
    mount();
    await screen.findAllByText('Alpha note');
    const main = document.querySelector('.all-objects-main');
    expect(main).not.toHaveClass('all-objects-main--bulk');
    fireEvent.keyDown(document, { key: '3' });
    await screen.findByRole('table');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Alpha note' }));
    expect(screen.getByRole('toolbar', { name: /Bulk actions/ })).toBeInTheDocument();
    expect(main).toHaveClass('all-objects-main--bulk');
  });

  it('View → Compact sets the table density class', async () => {
    mount();
    await screen.findAllByText('Alpha note');
    fireEvent.keyDown(document, { key: '3' });
    const table = await screen.findByRole('table');
    expect(table).not.toHaveClass('objects-table--compact');
    fireEvent.click(screen.getByRole('button', { name: 'View' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Compact/ }));
    expect(screen.getByRole('table')).toHaveClass('objects-table--compact');
  });

  it('"Export" opens the existing export dialog', async () => {
    mount();
    await screen.findAllByText('Alpha note');
    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    expect(await screen.findByRole('dialog', { name: 'Export filtered results' })).toBeInTheDocument();
  });

  it('"Save view…" stores the current filters as a saved view', async () => {
    mount('/objects?type=note');
    await screen.findByRole('button', { name: 'Remove filter Type: Note' });
    fireEvent.click(screen.getByRole('button', { name: 'View' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Save view…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save view' });
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Notes only' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    const saved = JSON.parse(localStorage.getItem(SAVED_FILTERS_KEY));
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ name: 'Notes only', filters: { typeFilter: 'note' } });
  });

  it('has no "Getting started" banner (Home has the onboarding checklist)', async () => {
    mount();
    await screen.findAllByText('Alpha note');
    expect(screen.queryByRole('region', { name: 'Getting started' })).toBeNull();
    expect(screen.queryByText('Getting started')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Got it' })).toBeNull();
  });

  describe('unapplied filter-panel edits', () => {
    const openPanel = () => fireEvent.click(screen.getByRole('button', { name: '+ Filter' }));
    const pickType = (value) => fireEvent.change(
      within(screen.getByRole('dialog', { name: 'Filters' })).getByLabelText('Type'),
      { target: { value } },
    );
    const escape = () => fireEvent.keyDown(screen.getByRole('dialog', { name: 'Filters' }), { key: 'Escape' });

    it('a cancelled edit (Esc) shows no chip and never reaches a search, even after paging or typing', async () => {
      sb.current.rpc.mockImplementation((name) =>
        Promise.resolve({ data: name === 'count_knowledge_objects' ? 40 : name.startsWith('search_') ? OBJECTS : null, error: null }));
      mount();
      await screen.findAllByText('Alpha note');
      await settle();
      openPanel();
      pickType('note');
      escape();
      expect(screen.queryByRole('dialog', { name: 'Filters' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Remove filter Type: Note' })).toBeNull();
      expect(where()).not.toContain('type=');

      fireEvent.click(screen.getAllByRole('button', { name: 'Page 2' })[0]);
      await settle();
      fireEvent.click(screen.getAllByRole('button', { name: 'Page 1' })[0]);
      await settle();
      fireEvent.change(screen.getByRole('searchbox', { name: 'Search knowledge objects' }), { target: { value: 'alpha' } });
      await act(async () => { await new Promise((r) => setTimeout(r, 400)); });

      expect(searchCalls().some(([, args]) => args.search_query === 'alpha')).toBe(true);
      searchCalls().forEach(([, args]) => expect(args.type_filter).toBeNull());
      expect(screen.queryByRole('button', { name: 'Remove filter Type: Note' })).toBeNull();

      // Reopened, the panel shows the applied filters, not the abandoned draft.
      openPanel();
      expect(within(screen.getByRole('dialog', { name: 'Filters' })).getByLabelText('Type')).toHaveValue('');
    });

    it('"Save view…" saves the applied filters, not a draft that was never applied', async () => {
      mount('/objects?status=active');
      await screen.findByRole('button', { name: 'Remove filter Status: Active' });
      openPanel();
      pickType('note');
      fireEvent.click(screen.getByRole('button', { name: 'View' }));
      fireEvent.click(screen.getByRole('menuitem', { name: 'Save view…' }));
      const dialog = await screen.findByRole('dialog', { name: 'Save view' });
      fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Active' } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
      const saved = JSON.parse(localStorage.getItem(SAVED_FILTERS_KEY));
      expect(saved[0].filters).toMatchObject({ statusFilter: 'active', typeFilter: '' });
    });

    it('on a phone, closing the Sheet without Apply drops the draft', async () => {
      stubMatchMedia((q) => q.includes('max-width: 768px'));
      mount();
      await screen.findAllByText('Alpha note');
      openPanel();
      pickType('note');
      fireEvent.keyDown(screen.getByRole('dialog', { name: 'Filters' }), { key: 'Escape' });
      await settle();
      expect(screen.queryByRole('button', { name: 'Remove filter Type: Note' })).toBeNull();
      openPanel();
      expect(within(screen.getByRole('dialog', { name: 'Filters' })).getByLabelText('Type')).toHaveValue('');
    });

    it('Apply still applies the panel: chip, URL and search follow it', async () => {
      mount();
      await screen.findAllByText('Alpha note');
      openPanel();
      pickType('note');
      fireEvent.click(within(screen.getByRole('dialog', { name: 'Filters' })).getByRole('button', { name: 'Apply' }));
      expect(screen.queryByRole('dialog', { name: 'Filters' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Remove filter Type: Note' })).toBeInTheDocument();
      expect(where()).toContain('type=note');
      await settle();
      expect(searchCalls().at(-1)[1]).toMatchObject({ type_filter: 'note' });
      openPanel();
      expect(within(screen.getByRole('dialog', { name: 'Filters' })).getByLabelText('Type')).toHaveValue('note');
    });
  });

  describe('selection mode on a phone (M48)', () => {
    function CaptureBar() {
      return <output data-testid="capture-bar">{useCaptureReplaced() ? 'replaced' : 'shown'}</output>;
    }
    const mountPhone = () => {
      stubMatchMedia((q) => q.includes('max-width: 768px'));
      return renderWithClient(
        <ToastProvider>
          <MemoryRouter initialEntries={['/objects']}>
            <MobileBarsProvider>
              <AllObjectsPage />
              <CaptureBar />
            </MobileBarsProvider>
            <Where />
          </MemoryRouter>
        </ToastProvider>,
      );
    };
    const rowLink = async (title) => (await screen.findAllByText(title))[0].closest('a');
    const hold = (ms) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });

    it('a 500 ms press on a row selects it: the header says "1 selected · Cancel" and the bulk bar replaces the capture bar', async () => {
      mountPhone();
      const link = await rowLink('Alpha note');
      expect(screen.getByTestId('capture-bar')).toHaveTextContent('shown');
      fireEvent.pointerDown(link, { pointerType: 'touch', clientX: 20, clientY: 20 });
      await hold(520);
      fireEvent.pointerUp(link, { pointerType: 'touch' });
      // The click that ends the press doesn't open the object.
      fireEvent.click(link, { detail: 1 });
      expect(where()).toBe('/objects');
      expect(screen.getByText('1 selected', { selector: '.all-objects-selected' })).toBeInTheDocument();
      expect(screen.getByRole('checkbox', { name: 'Select Alpha note' })).toBeChecked();
      expect(screen.getByRole('toolbar', { name: /Bulk actions/ })).toBeInTheDocument();
      expect(screen.getByTestId('capture-bar')).toHaveTextContent('replaced');

      // While selecting, a tap adds a row instead of opening it.
      fireEvent.pointerDown(await rowLink('Beta decision'), { pointerType: 'touch', clientX: 20, clientY: 90 });
      fireEvent.pointerUp(await rowLink('Beta decision'), { pointerType: 'touch' });
      fireEvent.click(await rowLink('Beta decision'), { detail: 1 });
      expect(where()).toBe('/objects');
      expect(screen.getByText('2 selected', { selector: '.all-objects-selected' })).toBeInTheDocument();

      // Cancel goes away with the selection: focus lands on the page heading, not <body>.
      const cancel = screen.getByRole('button', { name: 'Cancel' });
      cancel.focus();
      fireEvent.click(cancel);
      expect(screen.queryByRole('toolbar', { name: /Bulk actions/ })).toBeNull();
      expect(screen.getByRole('heading', { level: 1, name: 'All objects' })).toHaveFocus();
      expect(screen.getByTestId('capture-bar')).toHaveTextContent('shown');
    });

    it('a shorter press, or one that moves (a scroll), is a normal tap: it opens the object', async () => {
      mountPhone();
      const link = await rowLink('Alpha note');
      fireEvent.pointerDown(link, { pointerType: 'touch', clientX: 20, clientY: 20 });
      fireEvent.pointerMove(link, { pointerType: 'touch', clientX: 20, clientY: 60 });
      await hold(520);
      expect(screen.queryByRole('toolbar', { name: /Bulk actions/ })).toBeNull();
      fireEvent.pointerDown(link, { pointerType: 'touch', clientX: 20, clientY: 20 });
      await hold(200);
      fireEvent.pointerUp(link, { pointerType: 'touch' });
      await hold(400);
      expect(screen.queryByRole('toolbar', { name: /Bulk actions/ })).toBeNull();
      fireEvent.click(link, { detail: 1 });
      expect(where()).toBe('/objects/o1');
    });

    it('a mouse held down is still a click (and can select text)', async () => {
      mountPhone();
      const link = await rowLink('Alpha note');
      fireEvent.pointerDown(link, { pointerType: 'mouse', clientX: 20, clientY: 20 });
      await hold(520);
      expect(screen.queryByRole('toolbar', { name: /Bulk actions/ })).toBeNull();
      fireEvent.pointerUp(link, { pointerType: 'mouse' });
      fireEvent.click(link, { detail: 1 });
      expect(where()).toBe('/objects/o1');
    });

    it('while selecting, Enter on a row (a click with detail 0) still opens it', async () => {
      mountPhone();
      const link = await rowLink('Alpha note');
      fireEvent.pointerDown(link, { pointerType: 'touch', clientX: 20, clientY: 20 });
      await hold(520);
      fireEvent.pointerUp(link, { pointerType: 'touch' });
      expect(screen.getByText('1 selected', { selector: '.all-objects-selected' })).toBeInTheDocument();
      fireEvent.click(await rowLink('Beta decision'), { detail: 0 });
      expect(where()).toBe('/objects/o2');
    });
  });

  it('object links never carry ?runPrompt=, even with the old run-prompt key in sessionStorage', async () => {
    sessionStorage.setItem('pks_run_prompt_template', JSON.stringify({ id: 'p1', name: 'Summary' }));
    try {
      mount();
      await screen.findAllByText('Alpha note');
      await settle();
      const objectLinks = screen.getAllByRole('link').map((a) => a.getAttribute('href')).filter((h) => h?.startsWith('/objects/'));
      expect(objectLinks.length).toBeGreaterThan(0);
      objectLinks.forEach((href) => expect(href).not.toContain('runPrompt'));
      fireEvent.keyDown(document, { key: '3' });
      const tableLinks = within(await screen.findByRole('table')).getAllByRole('link').map((a) => a.getAttribute('href'));
      expect(tableLinks.length).toBeGreaterThan(0);
      tableLinks.forEach((href) => expect(href).not.toContain('runPrompt'));
    } finally {
      sessionStorage.clear();
    }
  });
});
