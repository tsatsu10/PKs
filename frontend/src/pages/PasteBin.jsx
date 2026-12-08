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
import { useIsMobile } from '../breakpoints';
import './PasteBin.css';

const EMPTY = { title: '', content: '' };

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
  /** The fields as last loaded or saved, to tell whether they hold unsaved edits. */
  const [baseline, setBaseline] = useState(EMPTY);
  /** What to do once the user agrees to drop unsaved text. */
  const [pendingAction, setPendingAction] = useState(null);
  /** Set to move focus to the title after the next commit; on mobile, to the editor itself, scrolled into view. */
  const [focusRequest, setFocusRequest] = useState(null);
  const titleRef = useRef(null);
  const detailRef = useRef(null);
  const isMobile = useIsMobile();

  // Seed the editor once per selected item; user edits afterwards must not be overwritten.
  useEffect(() => {
    if (!selectedId) return;
    if (item && item.id === selectedId) {
      const loadedFields = { title: item.title ?? '', content: item.content ?? '' };
      setTitle(loadedFields.title);
      setContent(loadedFields.content);
      setBaseline(loadedFields);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, item?.id]);

  // Deleted elsewhere: say so and start a new snippet instead of a blank read-only editor.
  const missing = !!selectedId && itemQ.isSuccess && !item;
  useEffect(() => {
    if (!missing) return;
    startNew();
    setError('This snippet no longer exists.');
    invalidatePasteBin(queryClient);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missing]);

  // Queued as a microtask so it runs after a closing dialog hands focus back to its trigger. On
  // mobile not the title: focusing a field would raise the on-screen keyboard over the editor.
  useEffect(() => {
    if (!focusRequest) return;
    queueMicrotask(() => {
      if (!focusRequest.scroll) return titleRef.current?.focus();
      detailRef.current?.scrollIntoView?.({ block: 'start' });
      detailRef.current?.focus();
    });
  }, [focusRequest]);

  const focusTitle = () => setFocusRequest({ scroll: isMobile });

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
        setBaseline({ title, content });
        await invalidatePasteBin(queryClient);
        addToast('success', 'Snippet saved');
      } else {
        const { data, error: err } = await supabase
          .from('paste_bin')
          .insert({ user_id: user.id, title: title.trim() || null, content: content.trim() || '' })
          .select('id')
          .single();
        if (err) throw err;
        setBaseline({ title, content });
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
      startNew();
      focusTitle();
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

  /** Show `id` (or a new snippet when null); its fields stay empty (and Save and Copy off) until it loads. */
  function openPaste(id) {
    setSelectedId(id);
    setTitle('');
    setContent('');
    setBaseline(EMPTY);
    setError('');
  }

  function startNew() {
    openPaste(null);
  }

  /** Run `action` now, or after the user agrees to drop unsaved text. */
  const guard = (action) => {
    if (title !== baseline.title || content !== baseline.content) setPendingAction(() => action);
    else action();
  };

  function selectPaste(id) {
    if (id === selectedId) return;
    guard(() => {
      openPaste(id);
      // On mobile the editor sits below the whole list: bring it to the user.
      if (isMobile) focusTitle();
    });
  }

  function handleNew() {
    guard(() => {
      startNew();
      focusTitle();
    });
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

        <section ref={detailRef} className="snippets-detail" aria-label={selectedId ? 'Snippet' : 'New snippet'} tabIndex={-1}>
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
          {itemQ.error ? (
            <QueryError what="the snippet" error={itemQ.error} onRetry={() => itemQ.refetch()} />
          ) : (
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
          )}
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
      <ConfirmDialog
        open={pendingAction !== null}
        danger
        title="Discard your changes?"
        message="Your snippet hasn't been saved."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        onConfirm={() => { const action = pendingAction; setPendingAction(null); action?.(); }}
        onCancel={() => setPendingAction(null)}
      />
    </Page>
  );
}
