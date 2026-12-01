import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { renderWithClient } from '../test/queryTestUtils';

const sb = vi.hoisted(() => ({ current: null }));
vi.mock('../lib/supabase', async () => {
  const { mockSupabase } = await import('../test/supabaseMock');
  sb.current = mockSupabase();
  return { supabase: sb.current.client };
});
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));

import Notifications from './Notifications';

const ROWS = [
  { id: 'n1', type: 'object_created', title: 'Quick capture', body: 'New thought', read_at: null, related_type: null, related_id: null, created_at: new Date().toISOString() },
  { id: 'n2', type: 'prompt_completed', title: 'Prompt run saved', body: 'Seen', read_at: new Date().toISOString(), related_type: null, related_id: null, created_at: new Date().toISOString() },
];
const has = (call, m) => call.ops.some(([x]) => x === m);

beforeEach(() => {
  sb.current.calls.length = 0;
  sb.current.respond = (call) => (has(call, 'update') ? { data: null, error: null } : { data: has(call, 'is') ? ROWS.filter((r) => !r.read_at) : ROWS, error: null });
});

const mount = () => renderWithClient(<MemoryRouter><Notifications /></MemoryRouter>);

describe('Notifications page', () => {
  it('filters with a segmented control', async () => {
    mount();
    const filter = screen.getByRole('radiogroup', { name: 'Filter notifications' });
    expect(within(filter).getByRole('radio', { name: 'All' })).toHaveAttribute('aria-checked', 'true');
    expect(await screen.findByText('Seen')).toBeInTheDocument();
    fireEvent.click(within(filter).getByRole('radio', { name: 'Unread' }));
    await waitFor(() => expect(screen.queryByText('Seen')).toBeNull());
    expect(await screen.findByText('New thought')).toBeInTheDocument();
  });

  it('a read row keeps "Mark unread", which clears read_at for that row', async () => {
    mount();
    const row = (await screen.findByText('Seen')).closest('li');
    fireEvent.click(within(row).getByRole('button', { name: 'Mark unread' }));
    await waitFor(() => {
      const update = sb.current.calls.find((c) => c.table === 'notifications' && has(c, 'update'));
      expect(update.ops).toEqual(expect.arrayContaining([['update', [{ read_at: null }]], ['eq', ['id', 'n2']], ['eq', ['user_id', 'u1']]]));
    });
    expect(await within(row).findByRole('button', { name: 'Mark read' })).toBeInTheDocument();
  });

  it('an unread row keeps "Mark read"', async () => {
    mount();
    const row = (await screen.findByText('New thought')).closest('li');
    expect(within(row).getByRole('button', { name: 'Mark read' })).toBeInTheDocument();
  });
});
