import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, within, waitFor } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import { qk } from '../../../data/keys';
import { renderWithClient } from '../../../test/queryTestUtils';
import { ToastProvider } from '../../../components/ui/Toaster';

const sb = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('../../../test/supabaseMock').mockSupabase> }));
vi.mock('../../../lib/supabase', async () => {
  const { mockSupabase } = await import('../../../test/supabaseMock');
  sb.current = mockSupabase();
  return { supabase: sb.current.client };
});
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));

const sendTest = vi.hoisted(() => vi.fn());
vi.mock('../../../data/webhookDeliveries', async (orig) => ({
  ...(await orig<typeof import('../../../data/webhookDeliveries')>()),
  sendTestWebhook: sendTest,
}));

import IntegrationsSection from './IntegrationsSection';

type Row = { id: string; name: string; type: string; enabled: boolean; config: unknown; created_at: string; has_secret: boolean };
let rows: Row[] = [];
type Delivery = { id: string; event: string; status: string; attempts: number; next_attempt_at: string | null; last_status: number | null; last_error: string | null; created_at: string; delivered_at: string | null };
let deliveries: Delivery[] = [];

const opOf = (method: string) => sb.current!.calls.find((c) => c.table === 'integrations' && c.ops.some(([m]) => m === method));

beforeEach(() => {
  rows = [{
    id: 'w1',
    name: 'Zapier',
    type: 'webhook',
    enabled: true,
    config: { url: 'https://hooks.zapier.com/pks', events: ['object.created', 'prompt_run.completed'] },
    created_at: '2026-12-01T00:00:00Z',
    has_secret: true,
  }];
  deliveries = [];
  sendTest.mockReset();
  sendTest.mockResolvedValue(undefined);
  sb.current!.calls.length = 0;
  sb.current!.respond = (call) => {
    if (call.table === 'webhook_deliveries') return { data: deliveries, error: null };
    if (call.table !== 'integrations') return { data: [], error: null };
    const update = call.ops.find(([m]) => m === 'update');
    if (update) {
      const patch = update[1][0] as Partial<Row>;
      rows = rows.map((r) => ({ ...r, ...('enabled' in patch ? { enabled: !!patch.enabled } : {}) }));
      return { data: null, error: null };
    }
    if (call.ops.some(([m]) => m === 'insert' || m === 'delete')) return { data: null, error: null };
    return { data: rows, error: null };
  };
});

const renderSection = () => renderWithClient(<ToastProvider><IntegrationsSection /></ToastProvider>);
const card = async () => (await screen.findByText('https://hooks.zapier.com/pks')).closest('li') as HTMLElement;

describe('IntegrationsSection', () => {
  it('has the Webhooks heading, the copy and "Add webhook"', async () => {
    renderSection();
    expect(await screen.findByRole('heading', { level: 2, name: 'Webhooks' })).toBeInTheDocument();
    expect(screen.getByText('Send events to your own services.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add webhook' })).toBeInTheDocument();
  });

  it('a card shows the URL, the events and an enabled switch', async () => {
    renderSection();
    const li = await card();
    expect(within(li).getByText('object.created, prompt_run.completed')).toBeInTheDocument();
    expect(within(li).getByRole('switch', { name: 'Send events to Zapier' })).toHaveAttribute('aria-checked', 'true');
    expect(within(li).getByText('On')).toBeInTheDocument();
  });

  it('toggling the switch updates with enabled: false and shows "Off"', async () => {
    renderSection();
    const li = await card();
    fireEvent.click(within(li).getByRole('switch', { name: 'Send events to Zapier' }));
    await waitFor(() => {
      const upd = opOf('update');
      expect(upd?.ops).toContainEqual(['update', [{ enabled: false }]]);
      expect(upd?.ops).toContainEqual(['eq', ['id', 'w1']]);
      expect(upd?.ops).toContainEqual(['eq', ['user_id', 'u1']]);
    });
    expect(await within(li).findByText('Off')).toBeInTheDocument();
    expect(within(li).getByRole('switch', { name: 'Send events to Zapier' })).toHaveAttribute('aria-checked', 'false');
  });

  /** Holds every integrations update until `release()`; other calls answer as usual. */
  function holdUpdates() {
    const respond = sb.current!.respond;
    let release = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    sb.current!.respond = (call) => {
      if (!call.ops.some(([m]) => m === 'update')) return respond(call);
      return gate.then(() => respond(call)) as unknown as ReturnType<typeof respond>;
    };
    return () => release();
  }
  const updates = () => sb.current!.calls.filter((c) => c.table === 'integrations' && c.ops.some(([m]) => m === 'update'));

  it('the switch is disabled while its update runs, so a second tap sends nothing', async () => {
    renderSection();
    const li = await card();
    const release = holdUpdates();
    const sw = within(li).getByRole('switch', { name: 'Send events to Zapier' });
    fireEvent.click(sw);
    await waitFor(() => expect(sw).toBeDisabled());
    fireEvent.click(sw);
    expect(updates()).toHaveLength(1);
    release();
    expect(await within(li).findByText('Off')).toBeInTheDocument();
    await waitFor(() => expect(within(li).getByRole('switch', { name: 'Send events to Zapier' })).toBeEnabled());
    expect(updates()).toHaveLength(1);
  });

  it('Edit webhook Save is disabled while saving', async () => {
    renderSection();
    const li = await card();
    fireEvent.click(within(li).getByRole('button', { name: 'More actions for https://hooks.zapier.com/pks' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit webhook' });
    const release = holdUpdates();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    const saving = await within(dialog).findByRole('button', { name: 'Saving…' });
    expect(saving).toBeDisabled();
    fireEvent.click(saving);
    expect(updates()).toHaveLength(1);
    release();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit webhook' })).toBeNull());
  });

  it('"Add webhook" opens the form in a dialog and inserts the webhook', async () => {
    renderSection();
    await card();
    fireEvent.click(screen.getByRole('button', { name: 'Add webhook' }));
    const dialog = screen.getByRole('dialog', { name: 'Add webhook' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Name' }), { target: { value: 'Mine' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Webhook URL' }), { target: { value: 'https://api.mysite.dev/pks' } });
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Object created' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add webhook' }));
    await waitFor(() => {
      expect(opOf('insert')?.ops[0]).toEqual(['insert', [{
        user_id: 'u1', name: 'Mine', type: 'webhook', enabled: true,
        config: { url: 'https://api.mysite.dev/pks', events: ['object.created'] },
      }]]);
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('⋯ → Edit opens the config with the secret masked; Save keeps the secret', async () => {
    renderSection();
    const li = await card();
    fireEvent.click(within(li).getByRole('button', { name: 'More actions for https://hooks.zapier.com/pks' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit webhook' });
    expect(within(dialog).getByRole('textbox', { name: 'Webhook URL' })).toHaveValue('https://hooks.zapier.com/pks');
    expect(within(dialog).getByLabelText(/Secret/)).toHaveValue('********');
    expect(within(dialog).getByRole('checkbox', { name: 'Prompt run completed' })).toBeChecked();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      const upd = opOf('update');
      const patch = upd?.ops[0][1][0] as { config: Record<string, unknown> };
      expect(patch.config).toEqual({ url: 'https://hooks.zapier.com/pks', events: ['object.created', 'prompt_run.completed'] });
      expect(upd?.ops).toContainEqual(['eq', ['id', 'w1']]);
    });
  });

  it('⋯ → Delete asks first, then deletes', async () => {
    renderSection();
    const li = await card();
    fireEvent.click(within(li).getByRole('button', { name: 'More actions for https://hooks.zapier.com/pks' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    const confirm = screen.getByRole('dialog', { name: 'Remove this integration?' });
    expect(opOf('delete')).toBeUndefined();
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      const del = opOf('delete');
      expect(del?.ops).toContainEqual(['eq', ['id', 'w1']]);
      expect(del?.ops).toContainEqual(['eq', ['user_id', 'u1']]);
    });
  });

  const openMenu = async () => {
    const li = await card();
    fireEvent.click(within(li).getByRole('button', { name: 'More actions for https://hooks.zapier.com/pks' }));
  };
  const delivery = (o: Partial<Delivery>): Delivery => ({
    id: 'd1', event: 'object.created', status: 'delivered', attempts: 1, next_attempt_at: null,
    last_status: null, last_error: null, created_at: '2026-12-13T10:00:00Z', delivered_at: null, ...o,
  });

  it('an enabled webhook has "Send test" and "Delivery log" in its menu', async () => {
    renderSection();
    await openMenu();
    expect(screen.getByRole('menuitem', { name: 'Send test' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Delivery log' })).toBeInTheDocument();
  });

  it('a disabled webhook has "Delivery log" but no "Send test"', async () => {
    rows[0].enabled = false;
    renderSection();
    await openMenu();
    expect(screen.getByRole('menuitem', { name: 'Delivery log' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Send test' })).toBeNull();
  });

  it('"Send test" queues the event, toasts, and opens the delivery log', async () => {
    deliveries = [delivery({ id: 'd9', event: 'ping', status: 'pending', attempts: 0 })];
    renderSection();
    await openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Send test' }));
    await waitFor(() => expect(sendTest).toHaveBeenCalledWith('w1'));
    expect(await screen.findByText('Test event queued')).toBeInTheDocument();
    const dialog = await screen.findByRole('dialog', { name: 'Deliveries: Zapier' });
    expect(await within(dialog).findByText('Queued')).toBeInTheDocument();
  });

  it('"Send test" shows the new ping even when the cached log is still fresh', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
    const old = delivery({ id: 'old', event: 'object.created', status: 'delivered', attempts: 1 });
    client.setQueryData(qk.integrations.deliveries('w1'), [old]);
    deliveries = [delivery({ id: 'd9', event: 'ping', status: 'pending', attempts: 0 }), old];
    renderWithClient(<ToastProvider><IntegrationsSection /></ToastProvider>, client);
    await openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Send test' }));
    const dialog = await screen.findByRole('dialog', { name: 'Deliveries: Zapier' });
    expect(await within(dialog).findByText('Queued')).toBeInTheDocument();
  });

  it('shows the server message when "Send test" is refused', async () => {
    sendTest.mockRejectedValue(new Error('Turn this webhook on to send a test.'));
    renderSection();
    await openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Send test' }));
    expect(await screen.findByText('Turn this webhook on to send a test.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Deliveries: Zapier' })).toBeNull();
  });

  it('shows the server message for a 22023 error too', async () => {
    sendTest.mockRejectedValue({ code: '22023', message: 'Turn this webhook on to send a test.' });
    renderSection();
    await openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Send test' }));
    expect(await screen.findByText('Turn this webhook on to send a test.')).toBeInTheDocument();
  });

  it('shows "Webhook not found" for a 42501, not the sign-in hint', async () => {
    sendTest.mockRejectedValue({ code: '42501', message: 'Webhook not found' });
    renderSection();
    await openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Send test' }));
    expect(await screen.findByText('Webhook not found')).toBeInTheDocument();
  });

  it('keeps the sign-in hint for any other 42501', async () => {
    sendTest.mockRejectedValue({ code: '42501', message: 'permission denied' });
    renderSection();
    await openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Send test' }));
    expect(await screen.findByText(/Sign out and sign in again/)).toBeInTheDocument();
  });

  it('the log shows each delivery with its status, HTTP code and error', async () => {
    deliveries = [
      delivery({ id: 'a', status: 'failed', attempts: 6, last_status: 500, last_error: 'HTTP 500' }),
      delivery({ id: 'b', status: 'delivered', last_status: 200, delivered_at: '2026-12-13T10:00:01Z' }),
      delivery({ id: 'c', status: 'pending', attempts: 2, next_attempt_at: '2099-01-01T00:00:00Z', last_error: 'timed out' }),
    ];
    renderSection();
    await openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delivery log' }));
    const dialog = await screen.findByRole('dialog', { name: 'Deliveries: Zapier' });
    expect(await within(dialog).findByText('Failed')).toBeInTheDocument();
    expect(within(dialog).getByText('500')).toBeInTheDocument();
    expect(within(dialog).getByText('HTTP 500')).toBeInTheDocument();
    expect(within(dialog).getByText('Delivered')).toBeInTheDocument();
    expect(within(dialog).getByText('200')).toBeInTheDocument();
    expect(within(dialog).getByText('Retrying')).toBeInTheDocument();
    expect(within(dialog).getByText('timed out')).toBeInTheDocument();
  });

  it('an empty log says so', async () => {
    renderSection();
    await openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delivery log' }));
    const dialog = await screen.findByRole('dialog', { name: 'Deliveries: Zapier' });
    expect(await within(dialog).findByText('No deliveries yet.')).toBeInTheDocument();
  });
});
