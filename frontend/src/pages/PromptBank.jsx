import { useState, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/ui/Toaster';
import { supabase } from '../lib/supabase';
import { useNotifyError } from '../lib/useNotifyError';
import QueryError from '../components/QueryError';
import { usePromptsList, invalidatePrompts } from '../data/prompts';
import { MessageSquare, MessageSquareText, Plus, Trash2 } from 'lucide-react';
import AdaptiveDialog from '../components/ui/AdaptiveDialog';
import Button from '../components/ui/Button';
import Chip from '../components/ui/Chip';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import Field from '../components/ui/Field';
import IconButton from '../components/ui/IconButton';
import Input from '../components/ui/Input';
import Page from '../components/ui/Page';
import Popover from '../components/ui/Popover';
import Spinner from '../components/ui/Spinner';
import PromptForm from './prompts/PromptForm';
import UseOnPicker from './prompts/UseOnPicker';
import './PromptBank.css';

export default function PromptBank() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const queryClient = useQueryClient();
  const notifyError = useNotifyError();
  const listQ = usePromptsList(user?.id ?? null);
  const templates = useMemo(() => listQ.data ?? [], [listQ.data]);
  const loading = listQ.isPending;
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState(undefined);
  const [form, setForm] = useState({
    name: '',
    description: '',
    applies_to_types: [],
    tags: [],
    prompt_text: '',
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [saving, setSaving] = useState(false);
  /** The form as it was when the editor opened, to tell whether anything changed. */
  const [baseline, setBaseline] = useState('');
  /** What to do once the user agrees to drop unsaved edits. */
  const [pendingAction, setPendingAction] = useState(null);

  const allTags = useMemo(() => {
    const set = new Set();
    templates.forEach((t) => (t.tags || []).forEach((tag) => tag && set.add(tag.trim())));
    return Array.from(set).sort();
  }, [templates]);

  const filteredTemplates = useMemo(() => {
    let list = templates;
    if (tagFilter) {
      list = list.filter((t) => (t.tags || []).some((tag) => (tag || '').trim() === tagFilter));
    }
    if (!searchQuery.trim()) return list;
    const q = searchQuery.trim().toLowerCase();
    return list.filter(
      (t) =>
        (t.name || '').toLowerCase().includes(q) ||
        (t.description || '').toLowerCase().includes(q) ||
        (t.prompt_text || '').toLowerCase().includes(q) ||
        (t.tags || []).some((tag) => (tag || '').toLowerCase().includes(q))
    );
  }, [templates, searchQuery, tagFilter]);

  function startEditing(id, next) {
    setEditingId(id);
    setForm(next);
    setBaseline(JSON.stringify(next));
  }

  function openNew() {
    startEditing('new', { name: '', description: '', applies_to_types: [], tags: [], prompt_text: '' });
    setError('');
  }

  function openEdit(t) {
    startEditing(t.id, {
      name: t.name,
      description: t.description || '',
      applies_to_types: t.applies_to_types || [],
      tags: Array.isArray(t.tags) ? t.tags.filter(Boolean) : [],
      prompt_text: t.prompt_text || '',
    });
    setError('');
  }

  function closeEditor() {
    setEditingId(undefined);
    setDeleteConfirmId(null);
  }

  async function handleCopyPrompt(t) {
    if (!t?.prompt_text) return;
    try {
      await navigator.clipboard.writeText(t.prompt_text);
      addToast('success', 'Prompt copied to clipboard');
    } catch {
      addToast('error', 'Could not copy');
    }
  }

  async function handleSave() {
    setError('');
    if (!form.name.trim()) {
      setError('Name is required.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        applies_to_types: form.applies_to_types.length ? form.applies_to_types : [],
        tags: (form.tags || []).map((t) => t.trim()).filter(Boolean),
        prompt_text: form.prompt_text.trim(),
      };
      if (editingId && editingId !== 'new') {
        const { error: err } = await supabase
          .from('prompt_templates')
          .update(payload)
          .eq('id', editingId)
          .eq('user_id', user.id);
        if (err) throw err;
        addToast('success', 'Prompt updated');
      } else {
        const { error: err } = await supabase
          .from('prompt_templates')
          .insert({ user_id: user.id, ...payload });
        if (err) throw err;
        addToast('success', 'Prompt saved');
      }
      await invalidatePrompts(queryClient);
      closeEditor();
    } catch (e) {
      const msg = notifyError(e, 'Save failed');
      setError(msg);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    setError('');
    try {
      const { error: err } = await supabase
        .from('prompt_templates')
        .delete()
        .eq('id', id)
        .eq('user_id', user.id);
      if (err) throw err;
      await invalidatePrompts(queryClient);
      if (editingId === id) closeEditor();
      setDeleteConfirmId(null);
      addToast('success', 'Prompt deleted');
    } catch (e) {
      const msg = notifyError(e, 'Delete failed');
      setError(msg);
    }
  }

  const emptyListMessage =
    tagFilter && searchQuery.trim()
      ? `No prompts match "${searchQuery}" in "${tagFilter}".`
      : tagFilter
        ? `No prompts in "${tagFilter}".`
        : `No prompts match "${searchQuery}".`;

  if (loading) {
    return (
      <Page title="Prompts" width="wide">
        <Spinner />
      </Page>
    );
  }

  const editing = editingId !== undefined;
  const dirty = editing && JSON.stringify(form) !== baseline;
  /** Run `action` now, or after the user agrees to drop unsaved edits. */
  const guard = (action) => {
    if (dirty) setPendingAction(() => action);
    else action();
  };
  const categoryChip = (value, label) => (
    <Chip key={label} tone={tagFilter === value ? 'selected' : 'neutral'} pressed={tagFilter === value} onClick={() => setTagFilter(tagFilter === value ? '' : value)}>
      {label}
    </Chip>
  );

  return (
    <Page title="Prompts" width="wide" className="prompts" actions={<Button variant="primary" onClick={openNew}><Plus size={16} aria-hidden="true" />New prompt</Button>}>
      <p className="prompts-desc">Reusable instructions you run on notes</p>

      {error && !editing && <div className="ui-page-error" role="alert">{error}</div>}

      {templates.length > 0 && (
        <div className="prompts-filters">
          <Field label="Search prompts" labelHidden className="prompts-search">
            {(f) => <Input id={f.id} type="search" placeholder="Search prompts…" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />}
          </Field>
          {allTags.length > 0 && (
            <div className="prompts-chips prompts-categories" role="group" aria-label="Filter by category">
              {categoryChip('', 'All')}
              {allTags.map((tag) => categoryChip(tag, tag))}
            </div>
          )}
        </div>
      )}

      {listQ.error ? (
        <QueryError what="prompts" error={listQ.error} onRetry={() => listQ.refetch()} />
      ) : templates.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="No prompts yet"
          description="Save prompts you collect so you can copy them anytime or run them on a knowledge object."
          action={<Button variant="primary" onClick={openNew}>Save your first prompt</Button>}
        />
      ) : filteredTemplates.length === 0 ? (
        <p className="prompts-muted">{emptyListMessage}</p>
      ) : (
        <ul className="prompts-grid">
          {filteredTemplates.map((t) => (
            <li key={t.id} className="prompts-card">
              <span className="prompts-icon"><MessageSquareText size={16} aria-hidden="true" /></span>
              {/* The card's main button opens the editor; its actions are siblings, never nested (A7). */}
              <button type="button" className="prompts-card-main" onClick={() => openEdit(t)}>
                <span className="prompts-card-name">{t.name}</span>
                {t.description && <span className="prompts-card-desc">{t.description}</span>}
              </button>
              <div className="prompts-card-tags">
                {(t.tags || []).map((tag) => <Chip key={tag}>{tag}</Chip>)}
                <span className="prompts-muted">{(t.applies_to_types || []).length ? t.applies_to_types.join(', ') : 'all types'}</span>
              </div>
              <div className="prompts-card-actions">
                <Button size="sm" variant="ghost" onClick={() => handleCopyPrompt(t)}>Copy prompt</Button>
                <IconButton label={`Delete ${t.name}`} icon={Trash2} iconSize={16} onClick={() => setDeleteConfirmId(t.id)} />
                <Popover
                  label={`Use “${t.name}” on…`}
                  align="end"
                  className="prompts-use-on"
                  trigger={(p) => <Button size="sm" {...p}>Use on…</Button>}
                >
                  <UseOnPicker template={t} />
                </Popover>
              </div>
            </li>
          ))}
        </ul>
      )}

      <AdaptiveDialog
        open={editing}
        onClose={() => guard(closeEditor)}
        title={editingId === 'new' ? 'New prompt' : 'Edit prompt'}
        detent="large"
        footer={
          <>
            <Button variant="ghost" onClick={() => guard(closeEditor)} disabled={saving}>Cancel</Button>
            <Button variant="primary" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
          </>
        }
      >
        <PromptForm form={form} setForm={setForm} error={error} />
      </AdaptiveDialog>

      <ConfirmDialog
        open={pendingAction !== null}
        danger
        title="Discard your changes?"
        message="Your edits haven't been saved."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        onConfirm={() => { const action = pendingAction; setPendingAction(null); action?.(); }}
        onCancel={() => setPendingAction(null)}
      />
      <ConfirmDialog
        open={deleteConfirmId !== null}
        danger
        title="Delete this prompt?"
        message="This cannot be undone."
        confirmLabel="Delete"
        onConfirm={() => handleDelete(deleteConfirmId)}
        onCancel={() => setDeleteConfirmId(null)}
      />
    </Page>
  );
}
