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
  { id: 'o1', type: 'note', title: 'Gone', updated_at: '2026-11-01T00:00:00Z' },
  { id: 'o2', type: 'decision', title: 'Old plan', updated_at: '2026-10-01T00:00:00Z' },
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

describe('Trash table', () => {
  it('lists each object as a table row the smoke test can find', async () => {
    renderTrash();
    await screen.findByText('Gone');
    expect(screen.getByText('Objects you moved to Trash')).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Objects in Trash' });
    expect(within(table).getByRole('columnheader', { name: 'Moved to Trash' })).toBeInTheDocument();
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
    expect(call.ops).toContainEqual(['update', [{ is_deleted: true }]]);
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
    expect(call.ops).toContainEqual(['update', [{ is_deleted: false }]]);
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
