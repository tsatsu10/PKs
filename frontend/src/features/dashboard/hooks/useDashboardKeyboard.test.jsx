import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useRef } from 'react';
import { screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { renderWithClient } from '../../../test/queryTestUtils';
import { stubMatchMedia } from '../../../test/matchMedia';

vi.mock('../../../lib/supabase', async () => {
  const { mockSupabase } = await import('../../../test/supabaseMock');
  return { supabase: mockSupabase().client };
});

import { useDashboardKeyboard } from './useDashboardKeyboard';
import { PaletteProvider } from '../../shell/PaletteContext';

const OBJECTS = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
const noop = () => {};

function List() {
  const listScrollRef = useRef(null);
  useDashboardKeyboard({
    navigate: noop, location: { pathname: '/objects' }, showQuickAdd: false, setShowQuickAdd: noop, closeQuickAdd: noop,
    selectedIdsSize: 0, clearSelection: noop, searchInputRef: { current: null }, quickAddInputRef: { current: null },
    listScrollRef, objects: OBJECTS, listVirtualizer: { scrollToIndex: noop }, viewMode: 'table', setViewMode: noop,
    cardColumns: 1, streamItems: [], page: 1, totalPages: 1, handlePageChange: noop,
    resumeObject: null, pendingObject: null, sparkObject: null, runPromptSuffix: '',
  });
  return (
    <div ref={listScrollRef}>
      {OBJECTS.map((o, i) => (
        <div key={o.id} data-object-index={i}>
          <a href={`#${o.id}`} className="table-view-row">Row {o.id}</a>
        </div>
      ))}
    </div>
  );
}

let root;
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

const mount = () => renderWithClient(<MemoryRouter><PaletteProvider><List /></PaletteProvider></MemoryRouter>);
const row = (id) => screen.getByRole('link', { name: `Row ${id}` });

describe('useDashboardKeyboard list keys', () => {
  it('j and k move the focused row', async () => {
    mount();
    row('b').focus();
    fireEvent.keyDown(row('b'), { key: 'j' });
    await waitFor(() => expect(document.activeElement).toBe(row('c')));
    fireEvent.keyDown(row('c'), { key: 'k' });
    await waitFor(() => expect(document.activeElement).toBe(row('b')));
  });

  it('Ctrl+K opens the palette without moving the row, and closing it returns to that row', async () => {
    mount();
    row('b').focus();
    fireEvent.keyDown(row('b'), { key: 'k', ctrlKey: true });
    const input = screen.getByRole('combobox', { name: 'Search or run a command' });
    await new Promise((r) => setTimeout(r, 80));
    expect(document.activeElement).toBe(input);
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Command palette' })).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(row('b')));
    await new Promise((r) => setTimeout(r, 80));
    expect(document.activeElement).toBe(row('b'));
  });
});
