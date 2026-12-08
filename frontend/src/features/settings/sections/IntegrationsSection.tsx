import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import QueryError from '../../../components/QueryError';
import { SkeletonList } from '../../../components/Skeleton';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import { useAuth } from '../../../context/AuthContext';
import { INTEGRATION_TYPES, WEBHOOK_EVENTS } from '../../../constants';
import { useIntegrationsList, invalidateIntegrations, type IntegrationRow } from '../../../data/integrations';
import { supabase } from '../../../lib/supabase';
import { useNotifyError } from '../../../lib/useNotifyError';
import { SETTINGS_SECTIONS } from '../../shell/routeMeta';
import '../../../components/ui/Input.css';
import '../../../components/ui/Field.css';

type WebhookConfig = { url?: string; events?: string[]; secret?: string };
type AddForm = { name: string; type: string; webhookUrl: string; webhookEvents: string[]; webhookSecret: string };
type EditConfig = { url: string; events: string[]; secret: string };

const EMPTY_FORM: AddForm = { name: '', type: 'webhook', webhookUrl: '', webhookEvents: [], webhookSecret: '' };
const EMPTY_EDIT: EditConfig = { url: '', events: [], secret: '' };
const webhookConfig = (i: IntegrationRow) => (i.config ?? {}) as WebhookConfig;

/** Webhooks: add, configure, enable or disable, remove; and the API notes. */
export default function IntegrationsSection() {
  const { user } = useAuth() as { user: { id: string } | null };
  const queryClient = useQueryClient();
  const notifyError = useNotifyError();
  const listQ = useIntegrationsList(user?.id ?? null);
  const list = listQ.data ?? [];
  const loading = listQ.isPending;
  const [error, setError] = useState('');
  const [form, setForm] = useState<AddForm>(EMPTY_FORM);
  const [adding, setAdding] = useState(false);
  const [editingConfigId, setEditingConfigId] = useState<string | null>(null);
  const [editConfig, setEditConfig] = useState<EditConfig>(EMPTY_EDIT);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    const name = form.name.trim();
    if (!name || !user) return;
    if (form.type === 'webhook' && !form.webhookUrl?.trim()) {
      setError('Webhook URL is required');
      return;
    }
    setError('');
    setAdding(true);
    try {
      const payload: { user_id: string; name: string; type: string; enabled: boolean; config?: WebhookConfig } = { user_id: user.id, name, type: form.type, enabled: true };
      if (form.type === 'webhook') {
        payload.config = {
          url: form.webhookUrl.trim(),
          events: Array.isArray(form.webhookEvents) ? form.webhookEvents : [],
          ...(form.webhookSecret?.trim() ? { secret: form.webhookSecret.trim() } : {}),
        };
      }
      const { error: err } = await supabase
        .from('integrations')
        .insert(payload);
      if (err) throw err;
      await invalidateIntegrations(queryClient);
      setForm(EMPTY_FORM);
    } catch (err) {
      setError(notifyError(err, 'Failed to add integration'));
    } finally {
      setAdding(false);
    }
  }

  function openEditConfig(integration: IntegrationRow) {
    if (integration.type !== 'webhook') return;
    const c = webhookConfig(integration);
    setEditConfig({
      url: c.url || '',
      events: Array.isArray(c.events) ? [...c.events] : [],
      secret: integration.has_secret ? '********' : '',
    });
    setEditingConfigId(integration.id);
  }

  function toggleEditEvent(id: string) {
    setEditConfig((prev) =>
      prev.events.includes(id) ? { ...prev, events: prev.events.filter((e) => e !== id) } : { ...prev, events: [...prev.events, id] }
    );
  }

  async function saveEditConfig() {
    if (!editingConfigId || !editConfig.url?.trim()) {
      setError('Webhook URL is required');
      return;
    }
    if (!user) return;
    setError('');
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
      setEditingConfigId(null);
      setEditConfig(EMPTY_EDIT);
    } catch (err) {
      setError(notifyError(err, 'Failed to update webhook config'));
    }
  }

  async function toggleEnabled(id: string, enabled: boolean) {
    if (!user) return;
    setError('');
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
    }
  }

  async function handleDelete(id: string) {
    if (!user) return;
    if (!window.confirm('Remove this integration? Import history for it will remain but the integration will be deleted.')) return;
    setError('');
    try {
      const { error: err } = await supabase.from('integrations').delete().eq('id', id).eq('user_id', user.id);
      if (err) throw err;
      await invalidateIntegrations(queryClient);
    } catch (err) {
      setError(notifyError(err, 'Failed to delete'));
    }
  }

  const title = <h2 className="settings-section-title">{SETTINGS_SECTIONS.integrations}</h2>;

  if (loading) {
    return (
      <div className="settings-section">
        {title}
        <div role="status" aria-live="polite">
          <SkeletonList lines={5} />
        </div>
      </div>
    );
  }

  return (
    <div className="settings-section">
      {title}
      <p className="settings-desc">Send webhooks to your own services when you create an object, finish a prompt run or export an object. Enable or disable each one.</p>
      {error && <div className="ui-page-error" role="alert">{error}</div>}

      <Card as="section" title="Add integration" className="settings-card">
        <form onSubmit={handleAdd} className="integrations-form">
          <label className="ui-field">
            Name
            <input className="ui-input" type="text" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Notion import" required />
          </label>
          <label className="ui-field">
            Type
            <select className="ui-select" value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}>
              {INTEGRATION_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          {form.type === 'webhook' && (
            <div className="webhook-config">
              <label className="ui-field">
                Webhook URL
                <input className="ui-input" type="url" value={form.webhookUrl} onChange={(e) => setForm((f) => ({ ...f, webhookUrl: e.target.value }))} placeholder="https://..." required />
              </label>
              <div className="webhook-events">
                <span>Events</span>
                {WEBHOOK_EVENTS.map((ev) => (
                  <label key={ev.id} className="checkbox-label">
                    <input type="checkbox" checked={form.webhookEvents.includes(ev.id)} onChange={() => setForm((f) => ({ ...f, webhookEvents: f.webhookEvents.includes(ev.id) ? f.webhookEvents.filter((e) => e !== ev.id) : [...f.webhookEvents, ev.id] }))} />
                    {ev.label}
                  </label>
                ))}
              </div>
              <label className="ui-field">
                Secret (optional, for HMAC signing)
                <input className="ui-input" type="password" value={form.webhookSecret} onChange={(e) => setForm((f) => ({ ...f, webhookSecret: e.target.value }))} placeholder="Leave blank to skip signing" autoComplete="off" />
              </label>
            </div>
          )}
          {form.type === 'webhook' && (
            <p className="settings-desc">Each request is signed: verify <code>X-PKS-Signature-256: v1=&lt;hex&gt;</code> as HMAC-SHA256 of <code>&lt;X-PKS-Timestamp&gt;.&lt;body&gt;</code> with your secret, and reject timestamps older than 5 minutes.</p>
          )}
          <Button type="submit" variant="primary" disabled={adding}>{adding ? 'Adding…' : 'Add'}</Button>
        </form>
      </Card>

      <Card as="section" title="Your integrations" className="settings-card">
        {listQ.error ? (
          <QueryError what="integrations" error={listQ.error} onRetry={() => listQ.refetch()} />
        ) : list.length === 0 ? (
          <p className="settings-muted">No integrations yet. Add one to track imports or use with future API/webhooks.</p>
        ) : (
          <ul className="settings-list">
            {list.map((i) => {
              const url = webhookConfig(i).url;
              return (
                <li key={i.id} className="integration-item">
                  <div className="integration-info">
                    <span className="integration-name">{i.name}</span>
                    <span className="integration-meta">{i.type}</span>
                    {i.type === 'webhook' && url && <span className="integration-meta" title={url}>{url.slice(0, 40)}{url.length > 40 ? '…' : ''}</span>}
                  </div>
                  {i.type === 'webhook' && <Button size="sm" onClick={() => openEditConfig(i)}>Configure</Button>}
                  <label className="checkbox-label">
                    <input type="checkbox" checked={i.enabled} onChange={(e) => toggleEnabled(i.id, e.target.checked)} />
                    {i.enabled ? 'On' : 'Off'}
                  </label>
                  <Button variant="danger" size="sm" onClick={() => handleDelete(i.id)}>Remove</Button>
                  {editingConfigId === i.id && (
                    <div className="webhook-edit-overlay">
                      <div className="webhook-edit-box">
                        <h3>Webhook config</h3>
                        <label className="ui-field">URL <input className="ui-input" type="url" value={editConfig.url} onChange={(e) => setEditConfig((c) => ({ ...c, url: e.target.value }))} placeholder="https://..." /></label>
                        <div className="webhook-events">
                          <span>Events</span>
                          {WEBHOOK_EVENTS.map((ev) => (
                            <label key={ev.id} className="checkbox-label">
                              <input type="checkbox" checked={editConfig.events.includes(ev.id)} onChange={() => toggleEditEvent(ev.id)} />
                              {ev.label}
                            </label>
                          ))}
                        </div>
                        <label className="ui-field">Secret (optional) <input className="ui-input" type="password" value={editConfig.secret} onChange={(e) => setEditConfig((c) => ({ ...c, secret: e.target.value }))} placeholder="Leave blank or ******** to keep" autoComplete="off" /></label>
                        <div className="webhook-edit-actions">
                          <Button variant="primary" onClick={saveEditConfig}>Save</Button>
                          <Button onClick={() => { setEditingConfigId(null); setEditConfig(EMPTY_EDIT); }}>Cancel</Button>
                        </div>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card as="section" title="API & imports" className="settings-card">
        <p className="settings-desc">All data access is auth-protected via Supabase (JWT). Use the Supabase client with your project URL and anon key; pass the user session for RLS.</p>
        <ul className="api-bullets">
          <li><strong>Object CRUD:</strong> <code>knowledge_objects</code> table (insert, select, update, delete).</li>
          <li><strong>Search:</strong> RPC <code>search_knowledge_objects</code> (query, filters, pagination).</li>
          <li><strong>Export:</strong> Build TXT/MD in the app or replicate the export logic client-side.</li>
        </ul>
      </Card>
    </div>
  );
}
