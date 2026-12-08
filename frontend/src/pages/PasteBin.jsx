import { useState, useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ClipboardList, Copy, Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { formatRelativeTime } from '../lib/relativeTime';
import { useNotifyError } from '../lib/useNotifyError';
import { useToast } from '../components/ui/Toaster';
import QueryError from '../components/QueryError';
import LoadMore from '../components/LoadMore';
import TypeMark from '../components/TypeMark';
import Button from '../components/ui/Button';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import Input, { Textarea } from '../components/ui/Input';
import Page from '../components/ui/Page';
import { usePasteList, usePasteItem, invalidatePasteBin } from '../data/pasteBin';
import './PasteBin.css';

/** Snippets (board 20): a 380 px list beside the open snippet, its plain-text body editable. */
export default function PasteBin() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const notifyError = useNotifyError();
  const queryClient = useQueryClient();
  const { rows: pastes, query, removeRow } = usePasteList(user?.id ?? null);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const itemQ = usePasteItem(selectedId);
  const item = itemQ.data ?? null;
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const titleRef = useRef(null);

  // Seed the editor once per selected item; user edits afterwards must not be overwritten.
  useEffect(() => {
    if (!selectedId) return;
    if (item && item.id === selectedId) {
      setTitle(item.title ?? '');
      setContent(item.content ?? '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, item?.id]);

  async function handleSave() {
    if (!user?.id) return;
    setError('');
    setSaving(true);
    try {
      if (selectedId) {
        const { error: err } = await supabase
          .from('paste_bin')
          .update({ title: title.trim() || null, content: content.trim() || '', updated_at: new Date().toISOString() })
          .eq('id', selectedId)
          .eq('user_id', user.id);
        if (err) throw err;
        await invalidatePasteBin(queryClient);
        addToast('success', 'Snippet saved');
      } else {
        const { data, error: err } = await supabase
          .from('paste_bin')
          .insert({ user_id: user.id, title: title.trim() || null, content: content.trim() || '' })
          .select('id')
          .single();
        if (err) throw err;
        await invalidatePasteBin(queryClient);
        setSelectedId(data.id);
        addToast('success', 'Snippet created');
      }
    } catch (err) {
      setError(notifyError(err, 'Failed to save'));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    setConfirmDelete(false);
    if (!selectedId || !user?.id) return;
    setError('');
    try {
      const { error: err } = await supabase.from('paste_bin').delete().eq('id', selectedId).eq('user_id', user.id);
      if (err) throw err;
      removeRow(selectedId);
      invalidatePasteBin(queryClient);
      handleNew();
      addToast('success', 'Snippet deleted');
    } catch (err) {
      setError(notifyError(err, 'Failed to delete'));
    }
  }

  function handleCopy() {
    // Without a clipboard (an insecure context) writeText would throw before any promise exists.
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(content))
      .then(() => addToast('success', 'Copied'))
      .catch(() => addToast('error', 'Copy failed'));
  }

  /** Open another snippet; its fields stay empty (and Save and Copy off) until it loads. */
  function selectPaste(id) {
    if (id === selectedId) return;
    setSelectedId(id);
    setTitle('');
    setContent('');
  }

  function handleNew() {
    setSelectedId(null);
    setTitle('');
    setContent('');
    titleRef.current?.focus();
  }

  if (!user) return null;

  const loaded = !selectedId || item?.id === selectedId;

  const n = pastes.length;
  const count = `${n}${query.hasNextPage ? '+' : ''} ${n === 1 && !query.hasNextPage ? 'snippet' : 'snippets'}`;

  return (
    <Page
      title="Snippets"
      width="wide"
      className="snippets"
      actions={<Button variant="primary" onClick={handleNew}><Plus size={16} aria-hidden="true" />New snippet</Button>}
    >
      {!query.isPending && !query.error && <p className="snippets-count">{count}</p>}
      {error && <div className="ui-page-error" role="alert">{error}</div>}

      <div className="snippets-layout">
        <div className="snippets-list">
          {query.isPending ? (
            <p className="snippets-muted">Loading…</p>
          ) : query.error ? (
            <QueryError what="snippets" error={query.error} onRetry={() => query.refetch()} />
          ) : n === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title="No snippets yet"
              description="Keep code and text you reuse."
              action={<Button variant="primary" onClick={handleNew}>Create your first snippet</Button>}
            />
          ) : (
            <>
              <ul className="snippets-rows">
                {pastes.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      className="snippets-row"
                      aria-current={selectedId === p.id ? 'true' : undefined}
                      onClick={() => selectPaste(p.id)}
                    >
                      <span className="snippets-row-title" title={p.title || undefined}>{p.title || 'Untitled'}</span>
                      <span className="snippets-muted">{formatRelativeTime(p.updated_at ?? p.created_at)}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <LoadMore query={query} />
            </>
          )}
        </div>

        <section className="snippets-detail" aria-label={selectedId ? 'Snippet' : 'New snippet'}>
          <div className="snippets-head">
            <TypeMark type="snippet" size={36} />
            <Input
              ref={titleRef}
              className="snippets-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Untitled snippet"
              aria-label="Snippet title"
              readOnly={!loaded}
            />
            <Button onClick={handleCopy} disabled={!loaded || !content.trim()}>
              <Copy size={16} aria-hidden="true" />Copy
            </Button>
          </div>
          <Textarea
            className="snippets-code"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Paste code or text here…"
            spellCheck="false"
            rows={14}
            aria-label="Snippet content"
            readOnly={!loaded}
          />
          <div className="snippets-actions">
            {selectedId && <Button variant="danger" onClick={() => setConfirmDelete(true)}>Delete</Button>}
            <Button variant="primary" onClick={handleSave} disabled={saving || !loaded}>{saving ? 'Saving…' : 'Save'}</Button>
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        danger
        title="Delete this snippet?"
        message="This cannot be undone."
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </Page>
  );
}
