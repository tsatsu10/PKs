import { useId, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Ellipsis, Plus } from 'lucide-react';
import QueryError from '../../../components/QueryError';
import { SkeletonList } from '../../../components/Skeleton';
import AdaptiveDialog from '../../../components/ui/AdaptiveDialog';
import Badge, { type BadgeProps } from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Checkbox from '../../../components/ui/Checkbox';
import ConfirmDialog from '../../../components/ui/ConfirmDialog';
import Field from '../../../components/ui/Field';
import IconButton from '../../../components/ui/IconButton';
import Input from '../../../components/ui/Input';
import Menu from '../../../components/ui/Menu';
import Switch from '../../../components/ui/Switch';
import { useToast } from '../../../components/ui/Toaster';
import { useAuth } from '../../../context/AuthContext';
import { WEBHOOK_EVENTS } from '../../../constants';
import { useIntegrationsList, invalidateIntegrations, type IntegrationRow } from '../../../data/integrations';
import { qk } from '../../../data/keys';
import { sendTestWebhook, useWebhookDeliveries, type DeliveryRow } from '../../../data/webhookDeliveries';
import { formatRelativeTime } from '../../../lib/relativeTime';
import { supabase } from '../../../lib/supabase';
import { useNotifyError } from '../../../lib/useNotifyError';

type WebhookConfig = { url?: string; events?: string[]; secret?: string };
type AddForm = { name: string; webhookUrl: string; webhookEvents: string[]; webhookSecret: string };
type EditConfig = { url: string; events: string[]; secret: string };

const EMPTY_FORM: AddForm = { name: '', webhookUrl: '', webhookEvents: [], webhookSecret: '' };
const EMPTY_EDIT: EditConfig = { url: '', events: [], secret: '' };
const webhookConfig = (i: IntegrationRow) => (i.config ?? {}) as WebhookConfig;
const STATUS_BADGE: Record<DeliveryRow['status'], { label: string; tone: NonNullable<BadgeProps['tone']> }> = {
  pending: { label: 'Queued', tone: 'neutral' },
  delivering: { label: 'Sending', tone: 'neutral' },
  delivered: { label: 'Delivered', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};
const statusBadge = (d: DeliveryRow) => (d.status === 'pending' && d.attempts > 0 ? { label: 'Retrying', tone: 'warning' as const } : STATUS_BADGE[d.status]);
const toggled = (list: string[], id: string) => (list.includes(id) ? list.filter((e) => e !== id) : [...list, id]);

function EventChecks({ selected, onToggle }: { selected: string[]; onToggle: (id: string) => void }) {
  return (
    <fieldset className="webhook-events">
      <legend>Events</legend>
      {WEBHOOK_EVENTS.map((ev) => (
        <Checkbox key={ev.id} label={ev.label} checked={selected.includes(ev.id)} onChange={() => onToggle(ev.id)} />
      ))}
    </fieldset>
  );
}

function DeliveryLog({ integrationId }: { integrationId: string }) {
  const q = useWebhookDeliveries(integrationId);
  if (q.error) return <QueryError what="deliveries" error={q.error} onRetry={() => q.refetch()} />;
  if (q.isPending) return <div role="status" aria-live="polite"><SkeletonList lines={4} /></div>;
  const rows = q.data ?? [];
  if (rows.length === 0) return <p className="settings-muted">No deliveries yet.</p>;
  return (
    <table className="ui-table">
      <thead>
        <tr><th scope="col">Time</th><th scope="col">Event</th><th scope="col">Status</th><th scope="col">HTTP</th><th scope="col">Error</th></tr>
      </thead>
      <tbody>
        {rows.map((d) => {
          const badge = statusBadge(d);
          return (
            <tr key={d.id}>
              <td><time dateTime={d.created_at} title={new Date(d.created_at).toLocaleString()}>{formatRelativeTime(d.created_at)}</time></td>
              <td>{d.event}</td>
              <td><Badge tone={badge.tone}>{badge.label}</Badge></td>
              <td>{d.last_status ?? ''}</td>
              <td>{d.last_error ?? ''}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Webhooks: add, edit, enable or disable, delete. */
export default function IntegrationsSection() {
  const { user } = useAuth() as { user: { id: string } | null };
  const queryClient = useQueryClient();
  const notifyError = useNotifyError();
  const { addToast } = useToast();
  const addFormId = useId();
  const editFormId = useId();
  const listQ = useIntegrationsList(user?.id ?? null);
  const list = listQ.data ?? [];
  const loading = listQ.isPending;
  const [error, setError] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState<AddForm>(EMPTY_FORM);
  const [adding, setAdding] = useState(false);
  const [editingConfigId, setEditingConfigId] = useState<string | null>(null);
  const [editConfig, setEditConfig] = useState<EditConfig>(EMPTY_EDIT);
  const [savingEdit, setSavingEdit] = useState(false);
  /** Webhooks whose enabled update is running: their switch stays off until the list has refetched. */
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(() => new Set());
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [logId, setLogId] = useState<string | null>(null);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    const name = form.name.trim();
    if (!name || !user) return;
    if (!form.webhookUrl?.trim()) {
      setError('Webhook URL is required');
      return;
    }
    setError('');
    setAdding(true);
    try {
      const payload: { user_id: string; name: string; type: string; enabled: boolean; config: WebhookConfig } = {
        user_id: user.id,
        name,
        type: 'webhook',
        enabled: true,
        config: {
          url: form.webhookUrl.trim(),
          events: Array.isArray(form.webhookEvents) ? form.webhookEvents : [],
          ...(form.webhookSecret?.trim() ? { secret: form.webhookSecret.trim() } : {}),
        },
      };
      const { error: err } = await supabase
        .from('integrations')
        .insert(payload);
      if (err) throw err;
      await invalidateIntegrations(queryClient);
      setForm(EMPTY_FORM);
      setAddOpen(false);
    } catch (err) {
      setError(notifyError(err, 'Failed to add integration'));
    } finally {
      setAdding(false);
    }
  }

  function openAdd() {
    setError('');
    setAddOpen(true);
  }

  function openEditConfig(integration: IntegrationRow) {
    if (integration.type !== 'webhook') return;
    const c = webhookConfig(integration);
    setError('');
    setEditConfig({
      url: c.url || '',
      events: Array.isArray(c.events) ? [...c.events] : [],
      secret: integration.has_secret ? '********' : '',
    });
    setEditingConfigId(integration.id);
  }

  function closeEdit() {
    setEditingConfigId(null);
    setEditConfig(EMPTY_EDIT);
  }

  async function saveEditConfig() {
    if (!editingConfigId || !editConfig.url?.trim()) {
      setError('Webhook URL is required');
      return;
    }
    if (!user || savingEdit) return;
    setError('');
    setSavingEdit(true);
    try {
      const item = list.find((i) => i.id === editingConfigId);
      const secretTouched = editConfig.secret !== '********';
      const trimmedSecret = editConfig.secret.trim();
      const config = {
        url: editConfig.url.trim(),
        events: editConfig.events,
        // '********' (untouched) keeps the existing secret (omit the key). A non-empty new value
        // sets it. An emptied field clears it only when there was a secret to clear.
        ...(secretTouched && trimmedSecret ? { secret: trimmedSecret } : {}),
        ...(secretTouched && !trimmedSecret && item?.has_secret ? { secret: '' } : {}),
      };
      const { error: err } = await supabase
        .from('integrations')
        .update({ config, updated_at: new Date().toISOString() })
        .eq('id', editingConfigId)
        .eq('user_id', user.id);
      if (err) throw err;
      await invalidateIntegrations(queryClient);
      closeEdit();
    } catch (err) {
      setError(notifyError(err, 'Failed to update webhook config'));
    } finally {
      setSavingEdit(false);
    }
  }

  async function toggleEnabled(id: string, enabled: boolean) {
    if (!user || busyIds.has(id)) return;
    setError('');
    setBusyIds((s) => new Set(s).add(id));
    try {
      const { error: err } = await supabase
        .from('integrations')
        .update({ enabled })
        .eq('id', id)
        .eq('user_id', user.id);
      if (err) throw err;
      await invalidateIntegrations(queryClient);
    } catch (err) {
      setError(notifyError(err, 'Failed to update'));
    } finally {
      setBusyIds((s) => {
        const next = new Set(s);
        next.delete(id);
        return next;
      });
    }
  }

  async function sendTest(id: string) {
    try {
      await sendTestWebhook(id);
      await queryClient.invalidateQueries({ queryKey: qk.integrations.deliveries(id) });
      addToast('success', 'Test event queued');
      setLogId(id);
    } catch (err) {
      // The RPC's 22023 and "Webhook not found" (42501) messages are written for people but are not P0001.
      // Its other 42501 (no signed-in user) keeps the sign-in hint.
      const { code, message } = (err ?? {}) as { code?: string; message?: string };
      const own = code === '22023' || (code === '42501' && message === 'Webhook not found');
      notifyError(err, own && message ? { message } : 'Failed to send test');
    }
  }

  async function handleDelete(id: string) {
    setDeleteId(null);
    if (!user) return;
    setError('');
    try {
      const { error: err } = await supabase.from('integrations').delete().eq('id', id).eq('user_id', user.id);
      if (err) throw err;
      await invalidateIntegrations(queryClient);
    } catch (err) {
      setError(notifyError(err, 'Failed to delete'));
    }
  }

  const dialogOpen = addOpen || editingConfigId !== null;
  const errorBox = error ? <div className="ui-page-error" role="alert">{error}</div> : null;
  const head = (
    <div className="settings-head">
      <div>
        <h2 className="settings-section-title">Webhooks</h2>
        <p className="settings-desc">Send events to your own services.</p>
      </div>
      <Button variant="primary" onClick={openAdd}><Plus size={16} aria-hidden="true" />Add webhook</Button>
    </div>
  );

  if (loading) {
    return (
      <div className="settings-section">
        {head}
        <div role="status" aria-live="polite">
          <SkeletonList lines={5} />
        </div>
      </div>
    );
  }

  return (
    <div className="settings-section">
      {head}
      {!dialogOpen && errorBox}

      {listQ.error ? (
        <QueryError what="integrations" error={listQ.error} onRetry={() => listQ.refetch()} />
      ) : list.length === 0 ? (
        <Card className="settings-card">
          <p className="settings-muted">No webhooks yet. Add one to send events to your own services.</p>
        </Card>
      ) : (
        <ul className="webhook-list">
          {list.map((i) => {
            const c = webhookConfig(i);
            const events = Array.isArray(c.events) ? c.events : [];
            const title = c.url || i.name;
            return (
              <li key={i.id} className="webhook-card">
                <span className={`webhook-dot${i.enabled ? ' webhook-dot--on' : ''}`} aria-hidden="true" />
                <div className="webhook-info">
                  <span className="webhook-url" title={title}>{title}</span>
                  <span className="webhook-meta">{i.type === 'webhook' ? (events.length ? events.join(', ') : 'No events') : i.type}</span>
                  {c.url && <span className="webhook-meta">{i.name}</span>}
                </div>
                <Switch checked={i.enabled} onChange={(next) => toggleEnabled(i.id, next)} label={`Send events to ${i.name}`} labelHidden stateLabel disabled={busyIds.has(i.id)} />
                <Menu
                  align="end"
                  trigger={(p) => <IconButton {...p} label={`More actions for ${title}`} icon={Ellipsis} iconSize={16} />}
                  items={[
                    ...(i.type === 'webhook' ? [{ id: 'edit', label: 'Edit', onSelect: () => openEditConfig(i) }] : []),
                    ...(i.type === 'webhook' && i.enabled ? [{ id: 'send-test', label: 'Send test', onSelect: () => { void sendTest(i.id); } }] : []),
                    ...(i.type === 'webhook' ? [{ id: 'log', label: 'Delivery log', onSelect: () => setLogId(i.id) }] : []),
                    { id: 'delete', label: 'Delete', danger: true, onSelect: () => setDeleteId(i.id) },
                  ]}
                />
              </li>
            );
          })}
        </ul>
      )}

      <AdaptiveDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add webhook"
        footer={
          <>
            <Button onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button type="submit" form={addFormId} variant="primary" disabled={adding}>{adding ? 'Adding…' : 'Add webhook'}</Button>
          </>
        }
      >
        <form id={addFormId} onSubmit={handleAdd} className="webhook-form">
          {errorBox}
          <Field label="Name">
            {(ids) => <Input id={ids.id} aria-describedby={ids.describedBy} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Zapier" required />}
          </Field>
          <Field label="Webhook URL">
            {(ids) => <Input id={ids.id} aria-describedby={ids.describedBy} type="url" value={form.webhookUrl} onChange={(e) => setForm((f) => ({ ...f, webhookUrl: e.target.value }))} placeholder="https://..." required />}
          </Field>
          <EventChecks selected={form.webhookEvents} onToggle={(id) => setForm((f) => ({ ...f, webhookEvents: toggled(f.webhookEvents, id) }))} />
          <Field label="Secret (optional, for HMAC signing)">
            {(ids) => <Input id={ids.id} aria-describedby={ids.describedBy} type="password" value={form.webhookSecret} onChange={(e) => setForm((f) => ({ ...f, webhookSecret: e.target.value }))} placeholder="Leave blank to skip signing" autoComplete="off" />}
          </Field>
          <p className="settings-desc">Each request is signed: verify <code>X-PKS-Signature-256: v1=&lt;hex&gt;</code> as HMAC-SHA256 of <code>&lt;X-PKS-Timestamp&gt;.&lt;body&gt;</code> with your secret, and reject timestamps older than 5 minutes.</p>
        </form>
      </AdaptiveDialog>

      <AdaptiveDialog
        open={editingConfigId !== null}
        onClose={closeEdit}
        title="Edit webhook"
        footer={
          <>
            <Button onClick={closeEdit}>Cancel</Button>
            <Button type="submit" form={editFormId} variant="primary" disabled={savingEdit}>{savingEdit ? 'Saving…' : 'Save'}</Button>
          </>
        }
      >
        <form id={editFormId} onSubmit={(e) => { e.preventDefault(); void saveEditConfig(); }} className="webhook-form">
          {errorBox}
          <Field label="Webhook URL">
            {(ids) => <Input id={ids.id} aria-describedby={ids.describedBy} type="url" value={editConfig.url} onChange={(e) => setEditConfig((c) => ({ ...c, url: e.target.value }))} placeholder="https://..." />}
          </Field>
          <EventChecks selected={editConfig.events} onToggle={(id) => setEditConfig((c) => ({ ...c, events: toggled(c.events, id) }))} />
          <Field label="Secret (optional)">
            {(ids) => <Input id={ids.id} aria-describedby={ids.describedBy} type="password" value={editConfig.secret} onChange={(e) => setEditConfig((c) => ({ ...c, secret: e.target.value }))} placeholder="Leave blank or ******** to keep" autoComplete="off" />}
          </Field>
        </form>
      </AdaptiveDialog>

      <AdaptiveDialog
        open={logId !== null}
        onClose={() => setLogId(null)}
        title={`Deliveries: ${list.find((i) => i.id === logId)?.name ?? ''}`}
        footer={<Button onClick={() => setLogId(null)}>Close</Button>}
      >
        {logId && <DeliveryLog integrationId={logId} />}
      </AdaptiveDialog>

      <ConfirmDialog
        open={deleteId !== null}
        danger
        title="Remove this integration?"
        message="Import history for it will remain but the integration will be deleted."
        confirmLabel="Delete"
        onConfirm={() => deleteId && handleDelete(deleteId)}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
}
