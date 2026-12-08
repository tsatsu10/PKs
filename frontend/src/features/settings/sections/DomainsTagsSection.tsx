import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import QueryError from '../../../components/QueryError';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import { useToast } from '../../../components/ui/Toaster';
import { useAuth } from '../../../context/AuthContext';
import { useTaxonomy, upsertTaxonomyEntity, removeTaxonomyEntity, invalidateTaxonomy } from '../../../data/taxonomy';
import { createDomain, createTag } from '../../../lib/entities';
import { getErrorMessage } from '../../../lib/errors';
import { supabase } from '../../../lib/supabase';
import { SETTINGS_SECTIONS } from '../../shell/routeMeta';
import '../../../components/ui/Input.css';

/** Domains and tags: add and remove. */
export default function DomainsTagsSection() {
  const { user } = useAuth() as { user: { id: string } | null };
  const { addToast } = useToast();
  const queryClient = useQueryClient();
  const taxonomy = useTaxonomy(user?.id ?? null);
  const { domains, tags } = taxonomy;
  const [newDomain, setNewDomain] = useState('');
  const [newTag, setNewTag] = useState('');
  const [addingDomain, setAddingDomain] = useState(false);
  const [addingTag, setAddingTag] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  async function addDomain(e: FormEvent) {
    e.preventDefault();
    const name = newDomain.trim();
    if (!name) return;
    setError('');
    setAddingDomain(true);
    try {
      const domain = await createDomain(name);
      setNewDomain('');
      if (domains.some((d) => d.id === domain.id)) {
        addToast('info', `Domain "${domain.name}" already exists`);
      } else {
        upsertTaxonomyEntity('domains', domain, queryClient);
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to add domain'));
    } finally {
      setAddingDomain(false);
    }
  }

  async function addTag(e: FormEvent) {
    e.preventDefault();
    const name = newTag.trim();
    if (!name) return;
    setError('');
    setAddingTag(true);
    try {
      const tag = await createTag(name);
      setNewTag('');
      if (tags.some((t) => t.id === tag.id)) {
        addToast('info', `Tag "${tag.name}" already exists`);
      } else {
        upsertTaxonomyEntity('tags', tag, queryClient);
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to add tag'));
    } finally {
      setAddingTag(false);
    }
  }

  async function deleteDomain(id: string) {
    if (!user) return;
    setError('');
    setDeletingId(id);
    try {
      await supabase.from('knowledge_object_domains').delete().eq('domain_id', id);
      const { error: err } = await supabase.from('domains').delete().eq('id', id).eq('user_id', user.id);
      if (err) throw err;
      removeTaxonomyEntity('domains', id, queryClient);
      await invalidateTaxonomy(queryClient);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to delete domain'));
    } finally {
      setDeletingId(null);
    }
  }

  async function deleteTag(id: string) {
    if (!user) return;
    setError('');
    setDeletingId(id);
    try {
      await supabase.from('knowledge_object_tags').delete().eq('tag_id', id);
      const { error: err } = await supabase.from('tags').delete().eq('id', id).eq('user_id', user.id);
      if (err) throw err;
      removeTaxonomyEntity('tags', id, queryClient);
      await invalidateTaxonomy(queryClient);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to delete tag'));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="settings-section">
      <h2 className="settings-section-title">{SETTINGS_SECTIONS['domains-tags']}</h2>
      {error && <div className="ui-page-error" role="alert">{error}</div>}
      {taxonomy.error && <QueryError what="domains and tags" error={taxonomy.error} onRetry={taxonomy.refetch} />}

      <Card as="section" title="Domains" className="settings-card">
        <p className="settings-desc">Domains group your knowledge by area (e.g. Health, Tech, Projects).</p>
        <form onSubmit={addDomain} className="settings-form">
          <input className="ui-input"
            type="text"
            value={newDomain}
            onChange={(e) => setNewDomain(e.target.value)}
            placeholder="New domain name"
            disabled={addingDomain}
          />
          <Button type="submit" variant="primary" disabled={addingDomain || !newDomain.trim()}>
            {addingDomain ? 'Adding…' : 'Add'}
          </Button>
        </form>
        <ul className="settings-list">
          {domains.map((d) => (
            <li key={d.id}>
              <span>{d.name}</span>
              <Button
                variant="danger" size="sm"
                onClick={() => deleteDomain(d.id)}
                disabled={deletingId === d.id}
              >
                {deletingId === d.id ? '…' : 'Remove'}
              </Button>
            </li>
          ))}
          {domains.length === 0 && <li className="muted">No domains yet.</li>}
        </ul>
      </Card>

      <Card as="section" title="Tags" className="settings-card">
        <p className="settings-desc">Tags are labels you can attach to any object (e.g. urgent, draft).</p>
        <form onSubmit={addTag} className="settings-form">
          <input className="ui-input"
            type="text"
            value={newTag}
            onChange={(e) => setNewTag(e.target.value)}
            placeholder="New tag name"
            disabled={addingTag}
          />
          <Button type="submit" variant="primary" disabled={addingTag || !newTag.trim()}>
            {addingTag ? 'Adding…' : 'Add'}
          </Button>
        </form>
        <ul className="settings-list">
          {tags.map((t) => (
            <li key={t.id}>
              <span>{t.name}</span>
              <Button
                variant="danger" size="sm"
                onClick={() => deleteTag(t.id)}
                disabled={deletingId === t.id}
              >
                {deletingId === t.id ? '…' : 'Remove'}
              </Button>
            </li>
          ))}
          {tags.length === 0 && <li className="muted">No tags yet.</li>}
        </ul>
      </Card>
    </div>
  );
}
