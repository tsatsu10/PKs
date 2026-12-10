import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor, within } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { createTestQueryClient } from '../test/queryTestUtils';
import { ToastProvider } from '../components/ui/Toaster';
import { holdNext } from '../features/object/testUtils';

const sb = vi.hoisted(() => ({ current: null }));
vi.mock('../lib/supabase', async () => {
  const { mockSupabase } = await import('../test/supabaseMock');
  sb.current = mockSupabase();
  return { supabase: sb.current.client };
});
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'owner' } }) }));

import Trash from './Trash';

const ROWS = [
  { id: 'o1', type: 'note', title: 'Gone', deleted_at: '2026-11-01T00:00:00Z' },
  { id: 'o2', type: 'decision', title: 'Old plan', deleted_at: '2026-10-01T00:00:00Z' },
];

function Where() {
  const { pathname } = useLocation();
  return <output data-testid="where">{pathname}</output>;
}

function renderTrash() {
  return render(
    <QueryClientProvider client={createTestQueryClient()}>
      <ToastProvider><MemoryRouter initialEntries={['/trash']}><Trash /><Where /></MemoryRouter></ToastProvider>
    </QueryClientProvider>,
  );
}

const updates = () => sb.current.calls.filter((c) => c.ops.some(([m]) => m === 'update'));
const rowOf = (title) => screen.getByText(title).closest('tr');

beforeEach(() => {
  sb.current.calls.length = 0;
  sb.current.rpc.mockReset();
  sb.current.rpc.mockImplementation(() => Promise.resolve({ data: [], error: null }));
  sb.current.bucket.remove = vi.fn(() => Promise.resolve({ data: null, error: null }));
  sb.current.respond = (call) => (call.ops.some(([m]) => m === 'update') ? { data: [], error: null } : { data: ROWS, error: null });
});

const isCount = (call) => call.ops.some(([m, [, opts]]) => m === 'select' && opts?.head);
/** Rows for the list, `count` for the head-only count query. */
const withCount = (count, rows = ROWS) => {
  sb.current.respond = (call) => (isCount(call) ? { data: null, error: null, count } : call.ops.some(([m]) => m === 'update') ? { data: [], error: null } : { data: rows, error: null });
};

describe('Trash table', () => {
  it('lists each object as a table row the smoke test can find', async () => {
    renderTrash();
    await screen.findByText('Gone');
    expect(screen.getByText('Objects you moved to Trash')).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Objects in Trash' });
    expect(within(table).getByRole('columnheader', { name: 'Deletes' })).toBeInTheDocument();
    const row = rowOf('Gone');
    expect(row).toHaveClass('trash-item');
    expect(within(row).getByRole('checkbox', { name: 'Select Gone' })).not.toBeChecked();
    expect(within(row).getByRole('button', { name: 'Restore' })).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Delete forever' })).toBeInTheDocument();
  });
});

describe('Trash restore', () => {
  it('removes the row at once, before the update finishes', async () => {
    renderTrash();
    await screen.findByText('Gone');
    const d = holdNext(sb.current);
    fireEvent.click(within(rowOf('Gone')).getByRole('button', { name: 'Restore' }));
    // The cache change reaches the page on the query client's next notify tick; the update is still held.
    await waitFor(() => expect(screen.queryByText('Gone')).not.toBeInTheDocument());
    await act(async () => { d.resolve({ data: [], error: null }); });
  });

  it('puts the row back when the update fails', async () => {
    renderTrash();
    await screen.findByText('Gone');
    const d = holdNext(sb.current);
    fireEvent.click(within(rowOf('Gone')).getByRole('button', { name: 'Restore' }));
    await act(async () => { d.resolve({ data: null, error: { code: 'PGRST000', message: 'down' } }); });
    await waitFor(() => expect(screen.getByText('Gone')).toBeInTheDocument());
  });

  it('says what came back, and Undo moves it to Trash again', async () => {
    renderTrash();
    await screen.findByText('Gone');
    fireEvent.click(within(rowOf('Gone')).getByRole('button', { name: 'Restore' }));
    const toast = (await screen.findByText('“Gone” restored')).closest('.ui-toast');
    expect(within(toast).getByRole('button', { name: 'Open' })).toBeInTheDocument();
    sb.current.calls.length = 0;
    fireEvent.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(updates()).toHaveLength(1));
    const [call] = updates();
    expect(call.table).toBe('knowledge_objects');
    expect(call.ops).toContainEqual(['update', [{ deleted_at: expect.any(String) }]]);
    expect(call.ops).toContainEqual(['in', ['id', ['o1']]]);
  });

  it('Open goes to the restored object', async () => {
    renderTrash();
    await screen.findByText('Gone');
    fireEvent.click(within(rowOf('Gone')).getByRole('button', { name: 'Restore' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Open' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/objects/o1');
  });
});

describe('Trash delete forever', () => {
  it('asks first, then deletes and removes the files it leaves behind', async () => {
    sb.current.rpc.mockImplementation(() => Promise.resolve({ data: [{ id: 'f1', filename: 'a.pdf', storage_key: 'owner/f1/a.pdf' }], error: null }));
    renderTrash();
    await screen.findByText('Gone');
    fireEvent.click(within(rowOf('Gone')).getByRole('button', { name: 'Delete forever' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete “Gone” forever?' });
    expect(sb.current.rpc).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete forever' }));
    await waitFor(() => expect(sb.current.bucket.remove).toHaveBeenCalledWith(['owner/f1/a.pdf']));
    expect(sb.current.rpc).toHaveBeenCalledWith('delete_object_permanently', { p_object_id: 'o1' });
    await waitFor(() => expect(screen.queryByText('Gone')).not.toBeInTheDocument());
    expect(screen.getByText('Old plan')).toBeInTheDocument();
  });

  it('refreshes the count and drops Empty trash after the last object is deleted forever', async () => {
    withCount(1, [ROWS[0]]);
    renderTrash();
    await screen.findByText('Gone');
    expect(await screen.findByText('1 object · Deleted forever 30 days after they’re moved here')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Empty trash' })).toBeInTheDocument();
    fireEvent.click(within(rowOf('Gone')).getByRole('button', { name: 'Delete forever' }));
    withCount(0, []);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete forever' }));
    await screen.findByText('Nothing in trash');
    await waitFor(() => expect(screen.queryByText(/1 object ·/)).not.toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Empty trash' })).not.toBeInTheDocument();
  });

  it('Cancel deletes nothing', async () => {
    renderTrash();
    await screen.findByText('Gone');
    fireEvent.click(within(rowOf('Gone')).getByRole('button', { name: 'Delete forever' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(sb.current.rpc).not.toHaveBeenCalled();
    expect(screen.getByText('Gone')).toBeInTheDocument();
  });
});

describe('Trash selection', () => {
  it('restores every selected row at once', async () => {
    renderTrash();
    await screen.findByText('Gone');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Gone' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Old plan' }));
    sb.current.calls.length = 0;
    fireEvent.click(screen.getByRole('button', { name: 'Restore 2 selected' }));
    await screen.findByText('2 objects restored');
    const [call] = updates();
    expect(call.ops).toContainEqual(['update', [{ deleted_at: null }]]);
    expect(call.ops).toContainEqual(['in', ['id', ['o1', 'o2']]]);
  });

  it('deletes every selected row forever after one question', async () => {
    renderTrash();
    await screen.findByText('Gone');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete 2 selected forever' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete 2 objects forever?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete forever' }));
    await waitFor(() => expect(sb.current.rpc).toHaveBeenCalledTimes(2));
    expect(sb.current.rpc).toHaveBeenCalledWith('delete_object_permanently', { p_object_id: 'o2' });
    await waitFor(() => expect(screen.queryByRole('table')).not.toBeInTheDocument());
  });
});

const FAIL = { data: null, error: { code: 'PGRST000', message: 'down' } };
const errorToast = () => document.querySelector('.ui-toast--error');
const rpcFailsFor = (badId) => sb.current.rpc.mockImplementation((_name, args) =>
  Promise.resolve(args.p_object_id === badId ? FAIL : { data: [{ id: `f-${args.p_object_id}`, filename: 'a.pdf', storage_key: `owner/${args.p_object_id}/a.pdf` }], error: null }));

describe('Trash failures', () => {
  it('a failed Undo says so', async () => {
    renderTrash();
    await screen.findByText('Gone');
    fireEvent.click(within(rowOf('Gone')).getByRole('button', { name: 'Restore' }));
    const toast = (await screen.findByText('“Gone” restored')).closest('.ui-toast');
    sb.current.respond = (call) => (call.ops.some(([m, [v]]) => m === 'update' && v.deleted_at) ? FAIL : { data: [], error: null });
    fireEvent.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(errorToast()).not.toBeNull());
  });

  it('a failed delete says so and keeps the row', async () => {
    sb.current.rpc.mockImplementation(() => Promise.resolve(FAIL));
    renderTrash();
    await screen.findByText('Gone');
    fireEvent.click(within(rowOf('Gone')).getByRole('button', { name: 'Delete forever' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete forever' }));
    await waitFor(() => expect(errorToast()).not.toBeNull());
    expect(screen.getByText('Gone')).toBeInTheDocument();
    expect(sb.current.bucket.remove).not.toHaveBeenCalled();
  });

  it('a bulk delete that fails partway counts what went and keeps the rest selected', async () => {
    rpcFailsFor('o2');
    renderTrash();
    await screen.findByText('Gone');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete 2 selected forever' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete forever' }));
    expect(await screen.findByText('1 of 2 deleted forever; 1 failed')).toBeInTheDocument();
    expect(sb.current.bucket.remove).toHaveBeenCalledWith(['owner/o1/a.pdf']);
    await waitFor(() => expect(screen.queryByText('Gone')).not.toBeInTheDocument());
    expect(screen.getByRole('checkbox', { name: 'Select Old plan' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Delete 1 selected forever' })).toBeInTheDocument();
  });

  it('warns when the attached files could not be removed', async () => {
    rpcFailsFor(null);
    sb.current.bucket.remove = vi.fn(() => Promise.resolve({ data: null, error: { message: 'storage down' } }));
    renderTrash();
    await screen.findByText('Gone');
    fireEvent.click(within(rowOf('Gone')).getByRole('button', { name: 'Delete forever' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete forever' }));
    expect(await screen.findByText('Deleted, but some attached files couldn’t be removed.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Gone')).not.toBeInTheDocument());
    expect(errorToast()).toBeNull();
  });
});

describe('Trash selection across pages', () => {
  it('rows from Load more arrive unselected and the selection holds', async () => {
    const first = Array.from({ length: 50 }, (_, i) => ({ id: `p${i}`, type: 'note', title: `Item ${i}`, deleted_at: new Date(Date.UTC(2026, 10, 30) - i * 60000).toISOString() }));
    const extra = { id: 'later', type: 'note', title: 'Later item', deleted_at: '2026-01-01T00:00:00Z' };
    sb.current.respond = (call) => ({ data: call.ops.some(([m]) => m === 'or') ? [extra] : first, error: null });
    renderTrash();
    await screen.findByText('Item 0');
    fireEvent.click(screen.getByLabelText('Select all'));
    fireEvent.click(screen.getByText('Load more'));
    await screen.findByText('Later item');
    expect(screen.getByLabelText('Select Later item')).not.toBeChecked();
    expect(screen.getByLabelText('Select Item 49')).toBeChecked();
    expect(screen.getByLabelText('Select all')).not.toBeChecked();
    expect(screen.getByText('Restore 50 selected')).toBeInTheDocument();
  }, 15000);
});

describe('Trash focus', () => {
  it('Restore moves focus to the next row', async () => {
    renderTrash();
    await screen.findByText('Gone');
    fireEvent.click(within(rowOf('Gone')).getByRole('button', { name: 'Restore' }));
    await waitFor(() => expect(within(rowOf('Old plan')).getByRole('button', { name: 'Restore' })).toHaveFocus());
  });

  it('Delete forever on the last row moves focus to the previous row, then to the heading', async () => {
    renderTrash();
    await screen.findByText('Gone');
    fireEvent.click(within(rowOf('Old plan')).getByRole('button', { name: 'Delete forever' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete forever' }));
    await waitFor(() => expect(within(rowOf('Gone')).getByRole('button', { name: 'Restore' })).toHaveFocus());
    fireEvent.click(within(rowOf('Gone')).getByRole('button', { name: 'Delete forever' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete forever' }));
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Trash' })).toHaveFocus());
  });

  it('keeps the dialog title while it closes', async () => {
    renderTrash();
    await screen.findByText('Gone');
    fireEvent.click(within(rowOf('Gone')).getByRole('button', { name: 'Delete forever' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText(/Delete 0 objects/)).not.toBeInTheDocument();
  });
});

describe('Trash countdown and Empty trash', () => {
  const DESC = 'objects · Deleted forever 30 days after they’re moved here';

  it('counts down to the purge, with the move time on hover', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-19T00:00:00Z'));
    try {
      renderTrash();
      await screen.findByText('Gone');
      const cell = within(rowOf('Gone')).getByText('Deletes in 12 days');
      expect(cell).toHaveClass('trash-when');
      expect(cell.getAttribute('title')).toMatch(/^Moved to Trash \S/);
    } finally { vi.useRealTimers(); }
  });

  it('shows the count and an Empty trash button, which asks first', async () => {
    withCount(3);
    renderTrash();
    await screen.findByText('Gone');
    expect(await screen.findByText(`3 ${DESC}`)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Empty trash' }));
    const dialog = screen.getByRole('dialog', { name: 'Empty trash?' });
    expect(within(dialog).getByText('This deletes all 3 objects in Trash and their attached files forever. You can’t undo this.')).toBeInTheDocument();
    expect(sb.current.rpc).not.toHaveBeenCalled();
  });

  it('says it in the singular for one object', async () => {
    withCount(1);
    renderTrash();
    await screen.findByText('Gone');
    expect(await screen.findByText('1 object · Deleted forever 30 days after they’re moved here')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Empty trash' }));
    expect(within(screen.getByRole('dialog')).getByText('This deletes 1 object in Trash and its attached files forever. You can’t undo this.')).toBeInTheDocument();
  });

  it('empties the trash, removes the files and says how many went', async () => {
    withCount(3);
    sb.current.rpc.mockImplementation(() => Promise.resolve({ data: { deleted: 3, files: [{ id: 'f1', filename: 'a.pdf', storage_key: 'owner/f1/a.pdf' }] }, error: null }));
    renderTrash();
    await screen.findByText('Gone');
    await screen.findByText(`3 ${DESC}`);
    fireEvent.click(screen.getByRole('button', { name: 'Empty trash' }));
    withCount(0, []);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Empty trash' }));
    expect(await screen.findByText('3 objects deleted forever')).toBeInTheDocument();
    expect(sb.current.rpc).toHaveBeenCalledWith('empty_trash', undefined);
    expect(sb.current.bucket.remove).toHaveBeenCalledWith(['owner/f1/a.pdf']);
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Trash' })).toHaveFocus());
    expect(screen.queryByRole('button', { name: 'Empty trash' })).not.toBeInTheDocument();
  });

  it('warns instead when attached files could not be removed', async () => {
    withCount(3);
    sb.current.rpc.mockImplementation(() => Promise.resolve({ data: { deleted: 3, files: [{ id: 'f1', filename: 'a.pdf', storage_key: 'owner/f1/a.pdf' }] }, error: null }));
    sb.current.bucket.remove = vi.fn(() => Promise.resolve({ data: null, error: { message: 'storage down' } }));
    renderTrash();
    await screen.findByText('Gone');
    await screen.findByText(`3 ${DESC}`);
    fireEvent.click(screen.getByRole('button', { name: 'Empty trash' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Empty trash' }));
    expect(await screen.findByText('Deleted, but some attached files couldn’t be removed.')).toBeInTheDocument();
    expect(screen.queryByText('3 objects deleted forever')).not.toBeInTheDocument();
  });

  it('has no Empty trash button when Trash is empty', async () => {
    withCount(0, []);
    renderTrash();
    await screen.findByText('Nothing in trash');
    expect(screen.queryByRole('button', { name: 'Empty trash' })).not.toBeInTheDocument();
  });

  it('swaps Empty trash for the selection actions while rows are selected', async () => {
    withCount(3);
    renderTrash();
    await screen.findByText('Gone');
    await screen.findByRole('button', { name: 'Empty trash' });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Gone' }));
    expect(screen.queryByRole('button', { name: 'Empty trash' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Restore 1 selected' })).toBeInTheDocument();
  });
});
