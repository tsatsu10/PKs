import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent, within, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { renderWithClient } from '../../../test/queryTestUtils';

const sb = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('../../../test/supabaseMock').mockSupabase> }));
vi.mock('../../../lib/supabase', async () => {
  const { mockSupabase } = await import('../../../test/supabaseMock');
  sb.current = mockSupabase();
  return { supabase: sb.current.client };
});
// Tokyo is UTC+9 all year: 2026-12-07T16:00Z is already 8 Dec there.
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', timezone: 'Asia/Tokyo' } }) }));

import ActivitySection from './ActivitySection';

const ROWS = [
  { id: '4', action: 'object_create', entity_type: 'knowledge_object', entity_id: 'o-alpha', payload: { title: 'Alpha' }, created_at: '2026-12-08T01:12:00Z' },
  { id: '3', action: 'export_run', entity_type: 'knowledge_object', entity_id: 'o-gamma', payload: { title: 'Gamma', format: 'md' }, created_at: '2026-12-07T16:00:00Z' },
  { id: '2', action: 'object_delete', entity_type: 'knowledge_object', entity_id: 'o-beta', payload: { title: 'Beta' }, created_at: '2026-12-07T09:02:00Z' },
  { id: '1', action: 'export_run', entity_type: 'export_job', entity_id: null, payload: { objectCount: 3, format: 'json' }, created_at: '2026-12-01T05:00:00Z' },
];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-08T03:00:00Z')); // 12:00 in Tokyo
  sb.current!.calls.length = 0;
  sb.current!.respond = (call) => ({ data: call.table === 'audit_logs' ? ROWS : [], error: null });
});
afterEach(() => vi.useRealTimers());

const renderSection = () => renderWithClient(<MemoryRouter><ActivitySection /></MemoryRouter>);
const auditCalls = () => sb.current!.calls.filter((c) => c.table === 'audit_logs');

describe('ActivitySection', () => {
  it('says which timezone the times are in', async () => {
    renderSection();
    expect(await screen.findByText(/Times are in Asia\/Tokyo\./)).toBeInTheDocument();
  });

  it('groups rows under Today, Yesterday and a date, with times in the profile timezone', async () => {
    renderSection();
    const today = await screen.findByRole('region', { name: 'Today' });
    const todayRows = within(today).getAllByRole('listitem');
    expect(todayRows).toHaveLength(2);
    expect(todayRows[0]).toHaveTextContent('You created “Alpha”');
    expect(todayRows[0]).toHaveTextContent('10:12');
    expect(todayRows[1]).toHaveTextContent('You exported “Gamma” as md');
    expect(todayRows[1]).toHaveTextContent('01:00');

    const yesterday = screen.getByRole('region', { name: 'Yesterday' });
    const yRows = within(yesterday).getAllByRole('listitem');
    expect(yRows).toHaveLength(1);
    expect(yRows[0]).toHaveTextContent('You moved “Beta” to Trash');
    expect(yRows[0]).toHaveTextContent('18:02');

    const older = screen.getByRole('region', { name: 'Tue 1 Dec' });
    expect(within(older).getByRole('listitem')).toHaveTextContent('You exported 3 objects as json');
  });

  it('a row about an object links to it', async () => {
    renderSection();
    const today = await screen.findByRole('region', { name: 'Today' });
    expect(within(today).getByRole('link', { name: 'View “Alpha”' })).toHaveAttribute('href', '/objects/o-alpha');
  });

  it('"Last 7 days" asks the server for rows from 7 days back', async () => {
    renderSection();
    await screen.findByRole('region', { name: 'Today' });
    expect(auditCalls().some((c) => c.ops.some(([m]) => m === 'gte'))).toBe(false);
    fireEvent.change(screen.getByRole('combobox', { name: 'Date range' }), { target: { value: '7d' } });
    await waitFor(() => {
      expect(auditCalls().some((c) => c.ops.some(([m, a]) => m === 'gte' && a[0] === 'created_at' && a[1] === '2026-12-01T00:00:00Z'))).toBe(true);
    });
  });

  it('"Last 30 days" asks from 30 days back', async () => {
    renderSection();
    await screen.findByRole('region', { name: 'Today' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Date range' }), { target: { value: '30d' } });
    await waitFor(() => {
      expect(auditCalls().some((c) => c.ops.some(([m, a]) => m === 'gte' && a[1] === '2026-11-08T00:00:00Z'))).toBe(true);
    });
  });

  it('Custom shows the From and To date inputs', async () => {
    renderSection();
    await screen.findByRole('region', { name: 'Today' });
    expect(screen.queryByLabelText('From')).toBeNull();
    fireEvent.change(screen.getByRole('combobox', { name: 'Date range' }), { target: { value: 'custom' } });
    const from = screen.getByLabelText('From');
    const to = screen.getByLabelText('To');
    expect(from).toHaveAttribute('type', 'date');
    expect(to).toHaveAttribute('type', 'date');
    fireEvent.change(to, { target: { value: '2026-12-05' } });
    await waitFor(() => {
      expect(auditCalls().some((c) => c.ops.some(([m, a]) => m === 'lte' && a[1] === '2026-12-05T23:59:59Z'))).toBe(true);
    });
  });

  it('the action filter is sent to the server', async () => {
    renderSection();
    await screen.findByRole('region', { name: 'Today' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Action' }), { target: { value: 'object_delete' } });
    await waitFor(() => {
      expect(auditCalls().some((c) => c.ops.some(([m, a]) => m === 'eq' && a[0] === 'action' && a[1] === 'object_delete'))).toBe(true);
    });
  });

  it('words tag and link rows, and says "A collaborator" when someone else did it', async () => {
    sb.current!.respond = (call) => ({
      data: call.table === 'audit_logs' ? [
        { id: '9', action: 'link_add', entity_type: 'knowledge_object', entity_id: 'o-a', actor_id: 'u2', payload: { title: 'Alpha', to_title: 'Beta' }, created_at: '2026-12-08T02:00:00Z' },
        { id: '8', action: 'tag_add', entity_type: 'knowledge_object', entity_id: 'o-a', actor_id: 'u1', payload: { title: 'Alpha', name: 'work' }, created_at: '2026-12-08T01:00:00Z' },
      ] : [],
      error: null,
    });
    renderSection();
    const today = await screen.findByRole('region', { name: 'Today' });
    const rows = within(today).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('A collaborator linked “Alpha” to “Beta”');
    expect(rows[1]).toHaveTextContent('You tagged “Alpha” “work”');
    expect(within(screen.getByRole('combobox', { name: 'Action' })).getByRole('option', { name: 'Restored from Trash' })).toHaveValue('object_restore');
  });

  it('words permanent deletes, and purges (done by the system, so no "You")', async () => {
    sb.current!.respond = (call) => ({
      data: call.table === 'audit_logs' ? [
        { id: '6', action: 'object_purged', entity_type: 'knowledge_object', entity_id: 'o-p', payload: { title: 'Old' }, created_at: '2026-12-08T02:00:00Z' },
        { id: '7', action: 'object_purged', entity_type: 'knowledge_object', entity_id: 'o-q', payload: {}, created_at: '2026-12-08T01:30:00Z' },
        { id: '5', action: 'object_delete_permanent', entity_type: 'knowledge_object', entity_id: 'o-d', payload: { title: 'Gone' }, created_at: '2026-12-08T01:00:00Z' },
      ] : [],
      error: null,
    });
    renderSection();
    const today = await screen.findByRole('region', { name: 'Today' });
    const rows = within(today).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('“Old” was deleted after 30 days in Trash');
    expect(rows[0]).not.toHaveTextContent('You');
    expect(rows[1]).toHaveTextContent('An object was deleted after 30 days in Trash');
    expect(rows[2]).toHaveTextContent('You deleted “Gone” forever');
    // The objects are gone, so there is nothing to open.
    expect(within(today).queryByRole('link')).not.toBeInTheDocument();
    const filter = screen.getByRole('combobox', { name: 'Action' });
    expect(within(filter).getByRole('option', { name: 'Deleted forever' })).toHaveValue('object_delete_permanent');
    expect(within(filter).getByRole('option', { name: 'Deleted after 30 days in Trash' })).toHaveValue('object_purged');
  });
});
