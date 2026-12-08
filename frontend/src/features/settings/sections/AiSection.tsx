import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import { useAuth } from '../../../context/AuthContext';
import { AI_PROVIDERS, DEFAULT_AI_PROVIDER, aiProviderLabel } from '../../../constants';
import { useAiProviders, invalidateAiProviders } from '../../../data/settings';
import { validateApiKeyForProvider } from '../../../lib/aiProviders';
import { supabase } from '../../../lib/supabase';
import { useNotifyError } from '../../../lib/useNotifyError';
import { SETTINGS_SECTIONS } from '../../shell/routeMeta';
import '../../../components/ui/Input.css';

type KeyCheck = { ok: true; key: string } | { ok: false; message: string };

/** The user's own AI API keys: add and remove (write-only). */
export default function AiSection() {
  const { user } = useAuth() as { user: { id: string } | null };
  const queryClient = useQueryClient();
  const notifyError = useNotifyError();
  const providersQ = useAiProviders(user?.id ?? null);
  const aiProviders = providersQ.data ?? [];
  const loading = providersQ.isPending;
  const [aiProviderName, setAiProviderName] = useState('');
  const [aiProviderKey, setAiProviderKey] = useState('');
  const [aiProviderType, setAiProviderType] = useState<string>(DEFAULT_AI_PROVIDER);
  const [addingAiProvider, setAddingAiProvider] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  async function addAiProvider(e: FormEvent) {
    e.preventDefault();
    const name = aiProviderName.trim();
    const keyCheck = validateApiKeyForProvider(aiProviderType, aiProviderKey) as KeyCheck;
    if (!name || !user) return;
    if (!keyCheck.ok) {
      setError(keyCheck.message);
      return;
    }
    setError('');
    setAddingAiProvider(true);
    try {
      const { error: err } = await supabase.from('user_ai_providers').insert({
        user_id: user.id,
        name,
        provider_type: aiProviderType,
        api_key: keyCheck.key,
      });
      if (err) throw err;
      setAiProviderName('');
      setAiProviderKey('');
      await invalidateAiProviders(queryClient);
    } catch (err) {
      setError(notifyError(err, 'Failed to add AI provider'));
    } finally {
      setAddingAiProvider(false);
    }
  }

  async function deleteAiProvider(id: string) {
    if (!user) return;
    setError('');
    setDeletingId(id);
    try {
      const { error: err } = await supabase.from('user_ai_providers').delete().eq('id', id).eq('user_id', user.id);
      if (err) throw err;
      await invalidateAiProviders(queryClient);
    } catch (err) {
      setError(notifyError(err, 'Failed to remove AI provider'));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="settings-section">
      <h2 className="settings-section-title">{SETTINGS_SECTIONS.ai}</h2>
      {loading ? (
        <p role="status" aria-live="polite">Loading…</p>
      ) : (
        <Card as="section" title="AI API keys" className="settings-card">
          <p className="settings-desc">Add your own DeepSeek or Claude API key and give it a name. You can then choose it in the Run prompt dropdown instead of the server default. Keys are write-only: they can't be read back, only removed.</p>
          {error && <div className="ui-page-error" role="alert">{error}</div>}
          <form onSubmit={addAiProvider} className="settings-form">
            <select className="ui-select"
              value={aiProviderType}
              onChange={(e) => setAiProviderType(e.target.value)}
              disabled={addingAiProvider}
              aria-label="Provider"
            >
              {AI_PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
            <input className="ui-input"
              type="text"
              value={aiProviderName}
              onChange={(e) => setAiProviderName(e.target.value)}
              placeholder={`e.g. My ${aiProviderLabel(aiProviderType)}`}
              disabled={addingAiProvider}
              aria-label="Provider name"
            />
            <input className="ui-input"
              type="password"
              value={aiProviderKey}
              onChange={(e) => setAiProviderKey(e.target.value)}
              placeholder={AI_PROVIDERS.find((p) => p.id === aiProviderType)?.keyPlaceholder}
              disabled={addingAiProvider}
              autoComplete="off"
              aria-label="API key"
            />
            <Button type="submit" variant="primary" disabled={addingAiProvider || !aiProviderName.trim() || !aiProviderKey.trim()}>
              {addingAiProvider ? 'Adding…' : 'Add'}
            </Button>
          </form>
          <ul className="settings-list">
            {aiProviders.map((p) => (
              <li key={p.id}>
                <span><strong>{p.name}</strong> ({aiProviderLabel(p.provider_type)})</span>
                <Button
                  variant="danger" size="sm"
                  onClick={() => deleteAiProvider(p.id)}
                  disabled={deletingId === p.id}
                >
                  {deletingId === p.id ? '…' : 'Remove'}
                </Button>
              </li>
            ))}
            {aiProviders.length === 0 && <li className="muted">No custom AI providers yet.</li>}
          </ul>
        </Card>
      )}
    </div>
  );
}
