import { useState, useMemo, useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { useNotifyError } from '../lib/useNotifyError';
import { useToast } from '../components/ui/Toaster';
import QueryError from '../components/QueryError';
import { useTemplatesList, invalidateTemplates } from '../data/templates';
import { Copy, LayoutTemplate, Plus, Trash2 } from 'lucide-react';
import Button, { ButtonLink } from '../components/ui/Button';
import Card from '../components/ui/Card';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import Field from '../components/ui/Field';
import Input from '../components/ui/Input';
import Page from '../components/ui/Page';
import Spinner from '../components/ui/Spinner';
import TemplateFields from './templates/TemplateFields';
import { useIsMobile } from '../breakpoints';
import './Templates.css';

const defaultSchema = {
  titleField: 'title',
  fields: [
    { key: 'title', label: 'Title', type: 'text', required: true },
    { key: 'content', label: 'Content', type: 'textarea', required: false },
  ],
};

function getFieldCount(template) {
  const schema = template?.schema && typeof template.schema === 'object'
    ? template.schema
    : (typeof template?.schema === 'string' ? (() => { try { return JSON.parse(template.schema || '{}'); } catch { return {}; } })() : template?.schema) || {};
  return (schema.fields || []).length;
}

export default function Templates() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const queryClient = useQueryClient();
  const notifyError = useNotifyError();
  const listQ = useTemplatesList(user?.id ?? null);
  const list = useMemo(() => listQ.data ?? [], [listQ.data]);
  const loading = listQ.isPending;
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState(undefined);
  const [form, setForm] = useState({ name: '', description: '', schema: defaultSchema });
  const [searchQuery, setSearchQuery] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [saving, setSaving] = useState(false);
  /** The form as it was when the editor opened, to tell whether anything changed. */
  const [baseline, setBaseline] = useState('');
  /** What to do once the user agrees to drop unsaved edits. */
  const [pendingAction, setPendingAction] = useState(null);
  /** Set when a template is chosen or created on mobile: the detail sits below the whole list, so bring it to the user. */
  const [focusRequest, setFocusRequest] = useState(null);
  const nameRef = useRef(null);
  const isMobile = useIsMobile();

  // Queued as a microtask so it runs after a closing dialog hands focus back to its trigger.
  // The detail itself, not Name: focusing a field would raise the on-screen keyboard over it.
  useEffect(() => {
    if (!focusRequest) return;
    queueMicrotask(() => {
      const detail = nameRef.current?.closest('.templates-detail');
      if (!detail) return;
      detail.scrollIntoView?.({ block: 'start' });
      detail.tabIndex = -1;
      detail.focus();
    });
  }, [focusRequest]);

  const filteredList = useMemo(() => {
    if (!searchQuery.trim()) return list;
    const q = searchQuery.trim().toLowerCase();
    return list.filter(
      (t) =>
        (t.name || '').toLowerCase().includes(q) ||
        (t.description || '').toLowerCase().includes(q)
    );
  }, [list, searchQuery]);

  function startEditing(id, next) {
    setEditingId(id);
    setForm(next);
    setBaseline(JSON.stringify(next));
  }

  function openNew() {
    startEditing('new', { name: '', description: '', schema: JSON.parse(JSON.stringify(defaultSchema)) });
    setError('');
    if (isMobile) setFocusRequest({});
  }

  function openEdit(t) {
    let schemaVal = defaultSchema;
    if (t.schema && typeof t.schema === 'object') {
      schemaVal = t.schema;
    } else if (t.schema) {
      try {
        schemaVal = JSON.parse(t.schema || JSON.stringify(defaultSchema));
      } catch {
        schemaVal = defaultSchema;
      }
    }
    startEditing(t.id, { name: t.name, description: t.description || '', schema: schemaVal });
    setError('');
  }

  function closeEditor() {
    setEditingId(undefined);
    setDeleteConfirmId(null);
  }

  function setSchemaField(updater) {
    setForm((f) => ({ ...f, schema: updater(f.schema) }));
  }

  function addField() {
    setSchemaField((s) => ({
      ...s,
      fields: [
        ...(s.fields || []),
        { key: `field_${Date.now()}`, label: 'New field', type: 'text', required: false },
      ],
    }));
  }

  function updateField(index, patch) {
    setSchemaField((s) => {
      const fields = [...(s.fields || [])];
      fields[index] = { ...fields[index], ...patch };
      return { ...s, fields };
    });
  }

  function removeField(index) {
    setSchemaField((s) => ({ ...s, fields: (s.fields || []).filter((_, i) => i !== index) }));
  }

  function validate() {
    const name = form.name.trim();
    if (!name) {
      setError('Template name is required.');
      return false;
    }
    const schema = form.schema || defaultSchema;
    const fields = schema.fields || [];
    const keys = new Set();
    for (const f of fields) {
      const k = (f.key || '').trim().toLowerCase().replace(/\s+/g, '_');
      if (!k) {
        setError('Every field must have a key.');
        return false;
      }
      if (keys.has(k)) {
        setError(`Duplicate field key: ${f.key}`);
        return false;
      }
      keys.add(k);
    }
    const titleField = (schema.titleField || '').trim();
    if (titleField && fields.length > 0) {
      const hasTitleField = fields.some(
        (f) => (f.key || '').trim().toLowerCase().replace(/\s+/g, '_') === titleField.toLowerCase().replace(/\s+/g, '_')
      );
      if (!hasTitleField) {
        setError('Title field must be one of the field keys.');
        return false;
      }
    }
    setError('');
    return true;
  }

  function sanitizeSchemaForDb(schemaObj) {
    const raw = schemaObj || defaultSchema;
    const titleField = (raw.titleField && String(raw.titleField).trim()) || 'title';
    const fields = (raw.fields || [])
      .map((f) => {
        const key = (f.key && String(f.key).trim()) || '';
        const field = {
          key,
          label: (f.label && String(f.label).trim()) || key || '',
          type: f.type === 'textarea' || f.type === 'select' ? f.type : 'text',
          required: !!f.required,
        };
        if (field.type === 'select' && Array.isArray(f.options)) {
          field.options = f.options.filter((o) => o != null && String(o).trim() !== '');
        } else if (field.type === 'select' && f.options) {
          const opts = typeof f.options === 'string' ? f.options.split(',').map((s) => s.trim()).filter(Boolean) : [];
          field.options = opts;
        }
        return field;
      })
      .filter((f) => f.key !== '');
    return { titleField, fields };
  }

  async function handleSave() {
    if (!user?.id) {
      setError('You must be signed in to save.');
      addToast('error', 'You must be signed in to save.');
      return;
    }
    if (!validate()) return;
    setError('');
    setSaving(true);
    try {
      const schemaForDb = sanitizeSchemaForDb(form.schema);
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        schema: schemaForDb,
      };
      if (editingId && editingId !== 'new') {
        const { error: err } = await supabase
          .from('templates')
          .update(payload)
          .eq('id', editingId)
          .eq('user_id', user.id);
        if (err) throw err;
        addToast('success', 'Template updated');
      } else {
        const { error: err } = await supabase
          .from('templates')
          .insert({ user_id: user.id, ...payload });
        if (err) throw err;
        addToast('success', 'Template created');
      }
      await invalidateTemplates(queryClient);
      closeEditor();
    } catch (e) {
      if (import.meta.env.DEV) console.error('Template save failed:', e);
      const msg = notifyError(e, 'Save failed');
      setError(msg);
    } finally {
      setSaving(false);
    }
  }

  async function handleDuplicate(t) {
    setError('');
    try {
      const raw =
        t.schema && typeof t.schema === 'object'
          ? t.schema
          : (() => { try { return JSON.parse(t.schema || '{}'); } catch { return defaultSchema; } })();
      const schema = sanitizeSchemaForDb(raw);
      const { data, error: err } = await supabase
        .from('templates')
        .insert({
          user_id: user.id,
          name: `${t.name} (copy)`,
          description: t.description || null,
          schema,
        })
        .select()
        .single();
      if (err) throw err;
      await invalidateTemplates(queryClient);
      openEdit(data);
      addToast('success', 'Template duplicated');
    } catch (e) {
      const msg = notifyError(e, 'Duplicate failed');
      setError(msg);
      addToast('error', msg);
    }
  }

  async function handleDelete(id) {
    setError('');
    try {
      const { error: err } = await supabase
        .from('templates')
        .delete()
        .eq('id', id)
        .eq('user_id', user.id);
      if (err) throw err;
      await invalidateTemplates(queryClient);
      if (editingId === id) closeEditor();
      setDeleteConfirmId(null);
      addToast('success', 'Template deleted');
    } catch (e) {
      const msg = notifyError(e, 'Delete failed');
      setError(msg);
      addToast('error', msg);
    }
  }

  const schema = form.schema || defaultSchema;

  if (loading) {
    return (
      <Page title="Templates">
        <Spinner label="Loading templates" />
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

  function selectTemplate(t) {
    openEdit(t);
    if (isMobile) setFocusRequest({});
  }

  const current = list.find((t) => t.id === editingId);

  return (
    <Page
      title="Templates"
      width="wide"
      className="templates"
      actions={<Button variant="primary" onClick={() => guard(openNew)}><Plus size={16} aria-hidden="true" />New template</Button>}
    >
      <p className="templates-desc">Guided forms for creating knowledge objects. Pick one when you create an object.</p>

      {error && <div className="ui-page-error" role="alert">{error}</div>}

      <div className="templates-layout">
        <div className="templates-list">
          {list.length > 0 && (
            <Field label="Search templates" labelHidden>
              {(f) => <Input id={f.id} type="search" placeholder="Search templates…" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />}
            </Field>
          )}

          {listQ.error ? (
            <QueryError what="templates" error={listQ.error} onRetry={() => listQ.refetch()} />
          ) : list.length === 0 ? (
            <EmptyState
              icon={LayoutTemplate}
              title="No templates yet"
              description="Create a template to get a guided form when adding new objects—e.g. meeting notes, reports, or SOPs."
              action={<Button variant="primary" onClick={() => guard(openNew)}>Create your first template</Button>}
            />
          ) : (
            <ul className="templates-rows">
              {filteredList.map((t) => (
                <li key={t.id}>
                  <button type="button" className="templates-row" aria-current={editingId === t.id ? 'true' : undefined} onClick={() => guard(() => selectTemplate(t))}>
                    <span className="templates-row-name" title={t.name}>{t.name}</span>
                    <span className="templates-muted">{getFieldCount(t)} fields</span>
                  </button>
                </li>
              ))}
              {filteredList.length === 0 && searchQuery.trim() && (
                <li className="templates-muted">No templates match “{searchQuery}”.</li>
              )}
            </ul>
          )}
        </div>

        {editing ? (
          <Card
            as="section"
            titleLevel={2}
            className="templates-detail"
            title={current?.name ?? 'New template'}
            actions={current && (
              <>
                <ButtonLink to={`/objects/new?template=${current.id}`} size="sm" variant="ghost">Use template</ButtonLink>
                <Button size="sm" variant="ghost" onClick={() => guard(() => handleDuplicate(current))}><Copy size={16} aria-hidden="true" />Duplicate</Button>
                <Button size="sm" variant="ghost" onClick={() => setDeleteConfirmId(current.id)}><Trash2 size={16} aria-hidden="true" />Delete</Button>
              </>
            )}
          >
            <Field label="Name">
              {(f) => <Input ref={nameRef} id={f.id} type="text" value={form.name} onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))} placeholder="e.g. Meeting note" required />}
            </Field>
            <Field label="Description (optional)">
              {(f) => <Input id={f.id} type="text" value={form.description} onChange={(e) => setForm((s) => ({ ...s, description: e.target.value }))} placeholder="Short description of when to use this template" />}
            </Field>
            <TemplateFields
              schema={schema}
              editorKey={editingId}
              onSchemaChange={setSchemaField}
              onAdd={addField}
              onUpdate={updateField}
              onRemove={removeField}
            />
            <div className="templates-footer">
              <Button variant="ghost" onClick={() => guard(closeEditor)} disabled={saving}>Cancel</Button>
              <Button variant="primary" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
            </div>
          </Card>
        ) : (
          <div className="templates-detail">
            <EmptyState
              icon={LayoutTemplate}
              title={list.length === 0 ? 'Create a template to get started.' : 'Select a template to edit, or create a new one.'}
            />
          </div>
        )}
      </div>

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
        title="Delete this template?"
        message="This cannot be undone. Objects created with this template will not be affected."
        confirmLabel="Delete"
        onConfirm={() => handleDelete(deleteConfirmId)}
        onCancel={() => setDeleteConfirmId(null)}
      />
    </Page>
  );
}
