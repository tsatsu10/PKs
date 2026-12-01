import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { onlineManager, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../context/AuthContext';
import { getErrorMessage } from '../../lib/errors';
import { logAudit } from '../../lib/audit';
import { deliverWebhookEvent } from '../../lib/webhooks';
import { createNotification } from '../../lib/notifications';
import { getDraft, setDraft, clearDraft, DRAFT_KEYS } from '../../lib/draftStorage';
import { ariaKeyshortcuts } from '../../lib/keyboardMap';
import { createObject } from '../../data/createObject';
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from '../../constants';
import { useToast } from '../../components/ui/Toaster';
import BlockNoteEditor from '../../components/BlockNoteEditor';
import Button, { ButtonLink } from '../../components/ui/Button';
import Field from '../../components/ui/Field';
import Input from '../../components/ui/Input';
import Kbd from '../../components/ui/Kbd';
import Switch from '../../components/ui/Switch';
import '../../components/ui/Page.css'; // .ui-page-error
import './QuickCapture.css';

const SAVE_KEYS = ['mod', '↵'];

export interface QuickCaptureFormProps {
  /** 'dialog': toast with Open, then close or (Capture another) reset. 'page': open the new object. */
  variant: 'dialog' | 'page';
  /** Dialog only: saved without "Capture another". */
  onDone?: () => void;
}

/**
 * Title + content, both required. Restores the tab's draft and keeps saving it; the draft is
 * cleared only once the object row exists. Saving creates the object and its notification.
 */
export default function QuickCaptureForm({ variant, onDone }: QuickCaptureFormProps) {
  const { user } = useAuth() as { user: { id: string } };
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [another, setAnother] = useState(false);
  // The editor loads its value only on mount: a new key empties it after "Capture another".
  const [editorKey, setEditorKey] = useState(0);
  const titleRef = useRef<HTMLInputElement>(null);
  const hasRestoredDraft = useRef(false);

  useEffect(() => {
    if (hasRestoredDraft.current) return;
    const draft = getDraft(DRAFT_KEYS.quick);
    if (!draft || (!draft.title?.trim() && !draft.content?.trim())) return;
    hasRestoredDraft.current = true;
    setTitle(draft.title ?? '');
    setContent(draft.content ?? '');
    addToast('success', 'Draft restored');
  }, [addToast]);

  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    draftTimerRef.current = setTimeout(() => setDraft(DRAFT_KEYS.quick, { title, content }), 500);
    return () => { if (draftTimerRef.current) clearTimeout(draftTimerRef.current); };
  }, [title, content]);

  function save() {
    if (saving) return;
    setError('');
    const t = title.trim();
    const c = content.trim();
    if (!t || !c) {
      setError('Title and content are required.');
      return;
    }
    // Write the draft now (not after the debounce), so the create's cleanup can tell whether
    // the stored draft is still this capture or a newer one ("Capture another").
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    const saved = { title, content };
    setDraft(DRAFT_KEYS.quick, saved);
    // The dialog closes or resets on save, so a create that can't reach the server would be
    // lost from view: offline, keep the dialog open instead (offline creation is Phase 6).
    if (variant === 'dialog' && !onlineManager.isOnline()) {
      setError('You’re offline. Your capture is kept here; save it once you’re back online.');
      return;
    }
    setSaving(true);
    try {
      const objectId = createObject({
        userId: user.id,
        row: { type: 'note', title: t, content: c, summary: null, source: null },
        onCreated: (createdId: string) => {
          // The draft goes only once the row exists (a failed create must not lose what was
          // typed), and only if it is still this capture's draft, not the next one's.
          const stored = getDraft(DRAFT_KEYS.quick);
          if (!stored || (stored.title === saved.title && stored.content === saved.content)) clearDraft(DRAFT_KEYS.quick);
          logAudit(user.id, AUDIT_ACTIONS.OBJECT_CREATE, AUDIT_ENTITY_TYPES.KNOWLEDGE_OBJECT, createdId, { title: t, type: 'note' });
          deliverWebhookEvent('object.created', { objectId: createdId, title: t, type: 'note' });
          createNotification(user.id, 'object_created', 'Quick capture', t.slice(0, 80), { type: 'knowledge_object', id: createdId });
        },
        // The dialog has already closed or reset: say so, and open the object, where Retry lives.
        // (The page variant navigates to the object, which shows the failure itself.)
        onFailed: variant === 'dialog'
          ? (failedId: string) => addToast('error', `Couldn’t create “${t}”`, { action: { label: 'Open', onClick: () => navigate(`/objects/${failedId}`) } })
          : undefined,
      }, queryClient);
      const path = `/objects/${objectId}`;
      if (variant === 'page') {
        addToast('success', 'Captured');
        navigate(path, { replace: true });
        return;
      }
      addToast('success', 'Captured', { action: { label: 'Open', onClick: () => navigate(path) } });
      if (!another) {
        onDone?.();
        return;
      }
      setTitle('');
      setContent('');
      setEditorKey((k) => k + 1);
      titleRef.current?.focus();
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to capture');
      addToast('error', msg);
      setError(msg);
    } finally {
      setSaving(false);
    }
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    save();
  };
  // Ctrl/⌘+Enter saves from either field, including the editor.
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    save();
  };

  const saveButton = (
    <Button type="submit" variant="primary" loading={saving} aria-keyshortcuts={ariaKeyshortcuts(['mod', 'Enter'])}>
      Save
    </Button>
  );

  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- a shortcut for the form's own submit button
    <form onSubmit={onSubmit} onKeyDown={onKeyDown} className={`app-capture-form app-capture-form--${variant}`}>
      {error && <div className="ui-page-error" role="alert">{error}</div>}
      <Field label="Title">
        {(f) => (
          // eslint-disable-next-line jsx-a11y/no-autofocus -- the form exists to type into this field
          <Input ref={titleRef} id={f.id} type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Short title" required autoFocus />
        )}
      </Field>
      <div className="app-capture-content">
        <span className="ui-field-label" aria-hidden="true">Content</span>
        <BlockNoteEditor
          key={editorKey}
          value={content}
          onChange={(val: string) => setContent(val)}
          minHeight={160}
          aria-label="Content"
        />
      </div>
      {variant === 'dialog' ? (
        <div className="app-capture-footer">
          <Switch checked={another} onChange={setAnother} label="Capture another" size="sm" />
          <span className="app-capture-hint" aria-hidden="true"><Kbd keys={SAVE_KEYS} /></span>
          {saveButton}
        </div>
      ) : (
        <div className="app-capture-footer">
          <ButtonLink to="/">Cancel</ButtonLink>
          {saveButton}
        </div>
      )}
    </form>
  );
}
