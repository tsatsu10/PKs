import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';

import { useAuth } from '../context/AuthContext';
import { formatRelativeTime } from '../lib/relativeTime';
import { useNotifyError } from '../lib/useNotifyError';
import { reportError } from '../lib/reportError';
import { useToast, UNDO_TTL_MS } from '../components/ui/Toaster';
import TypeMark from '../components/TypeMark';
import QueryError from '../components/QueryError';
import LoadMore from '../components/LoadMore';
import { SkeletonList } from '../components/Skeleton';
import Button, { ButtonLink } from '../components/ui/Button';
import Checkbox from '../components/ui/Checkbox';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import Page from '../components/ui/Page';
import { useTrashList, setTrashed } from '../data/trash';
import { optimistic } from '../data/optimistic';
import { qk } from '../data/keys';
import { invalidateObjectLists } from '../data/objects';
import { deleteObjectsForever } from './trash/deleteForever';
import './Trash.css';

const titleOf = (o) => o.title || 'Untitled';

/** Trash (board 28): a table of trashed objects to restore or delete forever, one at a time or selected. */
export default function Trash() {
  const { user } = useAuth();
  const client = useQueryClient();
  const navigate = useNavigate();
  const { addToast } = useToast();
  const notifyError = useNotifyError();
  const { rows: objects, query, removeRow } = useTrashList(user?.id ?? null);
  const [selected, setSelected] = useState(() => new Set());
  /** The rows "Delete forever" asks about: `{ ids, title }`. Kept after closing, so the title holds still. */
  const [confirm, setConfirm] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const tableRef = useRef(null);
  /** After rows leave: `{ gone, target }`, the row whose Restore gets focus once `gone` is off the page. */
  const pendingFocus = useRef(null);
  const [focusTick, setFocusTick] = useState(0);

  // The trigger's row is gone, so focus would fall to <body>: move it to the next row, else the
  // previous one, else the heading. Queued after the dialog's own focus return.
  useEffect(() => {
    const plan = pendingFocus.current;
    if (!plan || objects.some((o) => plan.gone.has(o.id))) return;
    pendingFocus.current = null;
    queueMicrotask(() => {
      const row = plan.target && tableRef.current?.querySelector(`tr[data-id="${plan.target}"] .trash-restore`);
      (row || document.querySelector('.trash .ui-page-title'))?.focus();
    });
  }, [objects, focusTick]);

  /** Plan focus for when `ids` leave the list (`rows` is the list as it was). */
  function focusAfterRemoving(ids, rows = objects) {
    const gone = new Set(ids);
    const at = rows.flatMap((o, i) => (gone.has(o.id) ? [i] : []));
    const next = rows.slice(Math.max(...at) + 1).find((o) => !gone.has(o.id))
      ?? rows.slice(0, Math.min(...at)).reverse().find((o) => !gone.has(o.id));
    pendingFocus.current = { gone, target: next?.id ?? null };
    setFocusTick((t) => t + 1);
  }

  function askDelete(ids, title) {
    setConfirm({ ids, title });
    setConfirmOpen(true);
  }

  // Rows that left the list (restored, deleted) drop out of the selection on their own.
  const selectedRows = objects.filter((o) => selected.has(o.id));
  const allSelected = objects.length > 0 && selectedRows.length === objects.length;

  function toggle(id, on) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  /** Undo after Restore: put the objects back in Trash. */
  async function retrash(ids) {
    try {
      await setTrashed(ids, user.id, true);
      await invalidateObjectLists(client);
    } catch (e) {
      notifyError(e, 'Undo failed');
    }
  }

  /** The rows leave the list at once and come back if the update fails. */
  async function restore(rows) {
    const ids = rows.map((o) => o.id);
    focusAfterRemoving(ids);
    try {
      await optimistic(client, {
        keys: [{ queryKey: qk.trash.list(), exact: true }],
        apply: () => ids.forEach(removeRow),
        run: () => setTrashed(ids, user.id, false),
      });
      const undo = { label: 'Undo', onClick: () => { void retrash(ids); } };
      if (rows.length === 1) {
        const open = { label: 'Open', onClick: () => navigate(`/objects/${ids[0]}`) };
        addToast('success', `“${titleOf(rows[0])}” restored`, { ttlMs: UNDO_TTL_MS, actions: [open, undo] });
      } else {
        addToast('success', `${rows.length} objects restored`, { ttlMs: UNDO_TTL_MS, action: undo });
      }
      invalidateObjectLists(client);
    } catch (e) {
      pendingFocus.current = null;
      notifyError(e, 'Restore failed');
    }
  }

  /** Delete forever, then say what happened: every failure, and files that couldn't be removed. */
  async function deleteForever(ids) {
    const before = objects;
    setDeleting(true);
    const { deleted, failed, firstError, filesLeft } = await deleteObjectsForever(ids, user.id, removeRow);
    setDeleting(false);
    setConfirmOpen(false);
    if (deleted.length) focusAfterRemoving(deleted, before);
    if (failed.length && ids.length === 1) {
      notifyError(firstError, 'Delete failed');
    } else if (failed.length) {
      reportError(firstError);
      addToast('error', `${deleted.length} of ${ids.length} deleted forever; ${failed.length} failed`);
      setSelected(new Set(failed));
    }
    if (filesLeft) addToast('info', 'Deleted, but some attached files couldn’t be removed.');
    else if (!failed.length) addToast('success', ids.length === 1 ? 'Deleted forever' : `${ids.length} objects deleted forever`);
  }

  const n = selectedRows.length;
  const actions = n > 0 && (
    <>
      <Button size="sm" onClick={() => restore(selectedRows)}>Restore {n} selected</Button>
      <Button size="sm" variant="danger" onClick={() => askDelete(selectedRows.map((o) => o.id), titleOf(selectedRows[0]))}>
        Delete {n} selected forever
      </Button>
    </>
  );

  return (
    <Page title="Trash" width="wide" className="trash" actions={actions}>
      <p className="trash-desc">Objects you moved to Trash</p>

      {query.isPending ? (
        <SkeletonList lines={6} />
      ) : query.error ? (
        <QueryError what="trash" error={query.error} onRetry={() => query.refetch()} />
      ) : objects.length === 0 ? (
        <EmptyState
          icon={Trash2}
          title="Nothing in trash"
          description="Deleted objects will appear here. You can restore them or delete them forever."
          action={<ButtonLink to="/" variant="primary">Back to Home</ButtonLink>}
        />
      ) : (
        <>
          <div className="trash-card">
            <table ref={tableRef} className="ui-table trash-table" aria-label="Objects in Trash">
              <thead>
                <tr>
                  <th className="trash-check">
                    <Checkbox
                      label="Select all"
                      labelHidden
                      checked={allSelected}
                      indeterminate={n > 0 && !allSelected}
                      onChange={(on) => setSelected(new Set(on ? objects.map((o) => o.id) : []))}
                    />
                  </th>
                  <th>Title</th>
                  <th>Moved to Trash</th>
                  <th><span className="ui-visually-hidden">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {objects.map((o) => (
                  <tr key={o.id} className="trash-item" data-id={o.id} data-selected={selected.has(o.id) || undefined}>
                    <td className="trash-check">
                      <Checkbox label={`Select ${titleOf(o)}`} labelHidden checked={selected.has(o.id)} onChange={(on) => toggle(o.id, on)} />
                    </td>
                    <td className="trash-name">
                      <div className="trash-object">
                        <TypeMark type={o.type} size={24} />
                        <span className="trash-title" title={titleOf(o)}>{titleOf(o)}</span>
                      </div>
                    </td>
                    <td className="trash-when">{formatRelativeTime(o.updated_at)}</td>
                    <td>
                      <div className="trash-actions">
                        <Button variant="ghost" size="sm" className="trash-restore" onClick={() => restore([o])}>Restore</Button>
                        <Button variant="ghost" size="sm" onClick={() => askDelete([o.id], titleOf(o))}>Delete forever</Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <LoadMore query={query} />
        </>
      )}

      <ConfirmDialog
        open={confirmOpen}
        danger
        title={confirm?.ids.length === 1 ? `Delete “${confirm.title}” forever?` : `Delete ${confirm?.ids.length ?? 0} objects forever?`}
        message={`This also deletes ${confirm?.ids.length === 1 ? 'its' : 'their'} attached files. You can’t undo this.`}
        confirmLabel="Delete forever"
        busy={deleting}
        onConfirm={() => deleteForever(confirm.ids)}
        onCancel={() => setConfirmOpen(false)}
      />
    </Page>
  );
}
