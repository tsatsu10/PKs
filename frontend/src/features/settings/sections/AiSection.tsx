import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import Banner from '../../../components/ui/Banner';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Field from '../../../components/ui/Field';
import Input from '../../../components/ui/Input';
import Select from '../../../components/ui/Select';
import { useAuth } from '../../../context/AuthContext';
import { AI_PROVIDERS, DEFAULT_AI_PROVIDER, aiProviderLabel } from '../../../constants';
import { useAiProviders, invalidateAiProviders } from '../../../data/settings';
import { validateApiKeyForProvider } from '../../../lib/aiProviders';
import { supabase } from '../../../lib/supabase';
import { useNotifyError } from '../../../lib/useNotifyError';
import { SETTINGS_SECTIONS } from '../../shell/routeMeta';

type KeyCheck = { ok: true; key: string } | { ok: false; message: string };

/** Board 04: every saved key as a row (several per provider allowed), the Add a key form, and who processes the text. */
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
        <>
          {error && <div className="ui-page-error" role="alert">{error}</div>}
          <Card as="section" title="Your API keys" className="settings-card">
            <p className="settings-desc">Add your own DeepSeek or Claude API key and give it a name. You can then choose it in the Run prompt dropdown instead of the server default. Keys are write-only: they can't be read back, only removed.</p>
            {aiProviders.length === 0 ? (
              <p className="settings-muted">No keys yet. Runs use the app's key.</p>
            ) : (
              <ul className="settings-keys">
                {aiProviders.map((p) => (
                  <li key={p.id} className="settings-key">
                    <div className="settings-key-info">
                      <span className="settings-row-name">{p.name}</span>
                      <span className="settings-key-meta">
                        {aiProviderLabel(p.provider_type)} · <span className="settings-key-saved">Key saved</span>
                      </span>
                    </div>
                    <Button variant="ghost" size="sm" aria-label={`Remove ${p.name}`} loading={deletingId === p.id}
                      onClick={() => deleteAiProvider(p.id)}>
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card as="section" title="Add a key" className="settings-card">
            <form onSubmit={addAiProvider} className="settings-stack">
              <div className="settings-grid">
                <Field label="Name">
                  {({ id }) => (
                    <Input id={id} value={aiProviderName} onChange={(e) => setAiProviderName(e.target.value)}
                      placeholder={`e.g. My ${aiProviderLabel(aiProviderType)}`} disabled={addingAiProvider} />
                  )}
                </Field>
                <Field label="Provider">
                  {({ id }) => (
                    <Select id={id} value={aiProviderType} onChange={(e) => setAiProviderType(e.target.value)} disabled={addingAiProvider}>
                      {AI_PROVIDERS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                    </Select>
                  )}
                </Field>
              </div>
              <Field label="API key" hint={AI_PROVIDERS.find((p) => p.id === aiProviderType)?.keyPlaceholder}>
                {({ id, describedBy }) => (
                  <Input id={id} type="password" value={aiProviderKey} onChange={(e) => setAiProviderKey(e.target.value)}
                    placeholder="Paste API key" disabled={addingAiProvider} autoComplete="off" aria-describedby={describedBy} />
                )}
              </Field>
              <Button type="submit" variant="primary" className="settings-submit" loading={addingAiProvider}
                disabled={!aiProviderName.trim() || !aiProviderKey.trim()}>
                Save key
              </Button>
            </form>
          </Card>

          <Banner tone="info" className="settings-info">
            When you run AI, the object text you choose is sent to Anthropic or DeepSeek to generate the answer. Answers are labelled as AI-written.
          </Banner>
        </>
      )}
    </div>
  );
}
