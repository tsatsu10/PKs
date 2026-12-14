import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { renderWithClient } from '../../test/queryTestUtils';
import type { mockSupabase } from '../../test/supabaseMock';

const sb = vi.hoisted(() => ({ current: null as null | ReturnType<typeof mockSupabase> }));
vi.mock('../../lib/supabase', async () => {
  const { mockSupabase } = await import('../../test/supabaseMock');
  sb.current = mockSupabase();
  return { supabase: sb.current.client };
});
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));

import NotificationCenter from './NotificationCenter';
import { axeViolations } from '../../test/axe';

type Call = { table: string; ops: Array<[string, unknown[]]> };
const now = Date.now();
const ROWS = [
  { id: 'n1', type: 'object_created', title: 'Quick capture', body: 'Unread thought', read_at: null, related_type: 'knowledge_object', related_id: 'o1', created_at: new Date(now - 5 * 60_000).toISOString() },
  { id: 'n2', type: 'prompt_completed', title: 'Prompt run saved', body: 'Already seen', read_at: new Date(now).toISOString(), related_type: null, related_id: null, created_at: new Date(now - 2 * 3600_000).toISOString() },
];
const has = (call: Call, method: string) => call.ops.some(([m]) => m === method);
const isCount = (call: Call) => call.ops.some(([m, a]) => m === 'select' && (a[1] as { head?: boolean } | undefined)?.head);

beforeEach(() => {
  sb.current!.calls.length = 0;
  sb.current!.respond = (call: Call) => {
    if (isCount(call)) return { data: null, error: null, count: 3 };
    if (has(call, 'update')) return { data: null, error: null };
    // The unread filter is .is('read_at', null).
    return { data: has(call, 'is') ? ROWS.filter((r) => !r.read_at) : ROWS, error: null };
  };
});
afterEach(() => cleanup());

const mount = () => renderWithClient(<MemoryRouter><NotificationCenter /></MemoryRouter>);
const openPanel = async () => {
  fireEvent.click(await screen.findByRole('button', { name: /^Notifications, \d+ unread/ }));
  return screen.getByRole('dialog', { name: 'Notifications' });
};

describe('NotificationCenter', () => {
  it('the bell names the unread count', async () => {
    mount();
    const bell = await screen.findByRole('button', { name: /^Notifications, 3 unread/ });
    expect(bell).toHaveAttribute('aria-haspopup', 'dialog');
    expect(bell).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens a popover dialog named "Notifications" with Unread / All', async () => {
    mount();
    const panel = await openPanel();
    expect(within(panel).getByRole('heading', { name: 'Notifications' })).toBeInTheDocument();
    const filter = within(panel).getByRole('radiogroup', { name: 'Filter notifications' });
    expect(within(filter).getByRole('radio', { name: /^Unread/ })).toHaveAttribute('aria-checked', 'true');
    expect(within(filter).getByRole('radio', { name: 'All' })).toBeInTheDocument();
  });

  it('Unread shows only unread rows; All shows both', async () => {
    mount();
    const panel = await openPanel();
    expect(await within(panel).findByText('Unread thought')).toBeInTheDocument();
    expect(within(panel).queryByText('Already seen')).toBeNull();
    fireEvent.click(within(panel).getByRole('radio', { name: 'All' }));
    expect(await within(panel).findByText('Already seen')).toBeInTheDocument();
    expect(within(panel).getByText('Unread thought')).toBeInTheDocument();
  });

  it('a row shows its relative time and unread state, and links to its object', async () => {
    mount();
    const panel = await openPanel();
    const link = await within(panel).findByRole('link', { name: /Quick capture/ });
    expect(link).toHaveAttribute('href', '/objects/o1');
    expect(link).toHaveTextContent('5m ago');
    expect(link).toHaveAccessibleName(/unread/i);
  });

  it('a reminder links to its object; a bundle export has no object to link to', async () => {
    const unread = { read_at: null, body: null, created_at: new Date(now - 60_000).toISOString() };
    const NEW_ROWS = [
      { id: 'n3', type: 'reminder_due', title: 'Reminder: Call Sam', related_type: 'knowledge_object', related_id: 'o9', ...unread },
      { id: 'n4', type: 'export_completed', title: 'Export ready', related_type: null, related_id: null, ...unread },
    ];
    sb.current!.respond = (call: Call) => (isCount(call) ? { data: null, error: null, count: 2 } : { data: NEW_ROWS, error: null });
    mount();
    const panel = await openPanel();
    expect(await within(panel).findByRole('link', { name: /Reminder: Call Sam/ })).toHaveAttribute('href', '/objects/o9');
    expect(within(panel).getByText('Export ready')).toBeInTheDocument();
    expect(within(panel).queryByRole('link', { name: /Export ready/ })).toBeNull();
  });

  it('a webhook_failing notification links to the integrations settings', async () => {
    const NEW_ROWS = [
      { id: 'n5', type: 'webhook_failing', title: 'Webhook failing', body: null, related_type: 'integration', related_id: 'i1', read_at: null, created_at: new Date(now - 60_000).toISOString() },
    ];
    sb.current!.respond = (call: Call) => (isCount(call) ? { data: null, error: null, count: 1 } : { data: NEW_ROWS, error: null });
    mount();
    const panel = await openPanel();
    expect(await within(panel).findByRole('link', { name: /Webhook failing/ })).toHaveAttribute('href', '/settings/integrations');
  });

  it('"Mark all read" updates every unread notification of the user', async () => {
    mount();
    const panel = await openPanel();
    fireEvent.click(within(panel).getByRole('button', { name: 'Mark all read' }));
    await waitFor(() => {
      const update = sb.current!.calls.find((c) => c.table === 'notifications' && has(c, 'update'));
      expect(update).toBeDefined();
      expect(update!.ops).toEqual(expect.arrayContaining([['eq', ['user_id', 'u1']], ['is', ['read_at', null]]]));
    });
  });

  it('"See all notifications" links to /notifications', async () => {
    mount();
    const panel = await openPanel();
    expect(within(panel).getByRole('link', { name: /See all notifications/ })).toHaveAttribute('href', '/notifications');
  });

  it('shows an error with Retry when the list fails', async () => {
    sb.current!.respond = (call: Call) => (isCount(call)
      ? { data: null, error: null, count: 3 }
      : { data: null, error: { code: 'PGRST000', message: 'down' } });
    mount();
    const panel = await openPanel();
    await waitFor(() => expect(within(panel).getByRole('alert')).toHaveTextContent("Couldn't load notifications."));
    expect(within(panel).getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it('has no axe structure violations with rows', async () => {
    mount();
    const panel = await openPanel();
    await within(panel).findByText('Unread thought');
    expect(await axeViolations(panel, ['aria-required-children', 'aria-required-parent', 'nested-interactive', 'aria-valid-attr-value', 'aria-allowed-attr', 'aria-allowed-role', 'label', 'button-name', 'link-name', 'duplicate-id-aria', 'list', 'listitem', 'heading-order'])).toEqual([]);
  });

  it('Escape closes it with focus back on the bell', async () => {
    mount();
    const panel = await openPanel();
    fireEvent.keyDown(within(panel).getByRole('radio', { name: /^Unread/ }), { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Notifications, 3 unread/ }));
  });
});
