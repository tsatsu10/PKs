import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, within, waitFor } from '@testing-library/react';
import { renderWithClient } from '../../../test/queryTestUtils';
import { ToastProvider } from '../../../components/ui/Toaster';

const sb = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('../../../test/supabaseMock').mockSupabase> }));
vi.mock('../../../lib/supabase', async () => {
  const { mockSupabase } = await import('../../../test/supabaseMock');
  sb.current = mockSupabase();
  return { supabase: sb.current.client };
});
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));

import IntegrationsSection from './IntegrationsSection';

type Row = { id: string; name: string; type: string; enabled: boolean; config: unknown; created_at: string; has_secret: boolean };
let rows: Row[] = [];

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
  sb.current!.calls.length = 0;
  sb.current!.respond = (call) => {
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
});
