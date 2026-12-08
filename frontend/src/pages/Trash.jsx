import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';

import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { FILES_BUCKET, getStoragePath } from '../lib/storage';
import { formatRelativeTime } from '../lib/relativeTime';
import { useNotifyError } from '../lib/useNotifyError';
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
  /** The rows "Delete forever" asks about: `{ ids, title }`. */
  const [confirm, setConfirm] = useState(null);
  const [deleting, setDeleting] = useState(false);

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
      notifyError(e, 'Restore failed');
    }
  }

  /** Delete each object for good, then remove the stored files it leaves behind. */
  async function deleteForever(ids) {
    setDeleting(true);
    try {
      for (const id of ids) {
        const { data: orphans, error: err } = await supabase.rpc('delete_object_permanently', { p_object_id: id });
        if (err) throw err;
        const paths = (orphans || []).map((f) => f.storage_key || getStoragePath(user.id, f.id, f.filename));
        if (paths.length) {
          const { error: storageErr } = await supabase.storage.from(FILES_BUCKET).remove(paths);
          if (storageErr && import.meta.env.DEV) console.warn('Storage cleanup failed:', storageErr);
        }
        removeRow(id);
      }
      addToast('success', ids.length === 1 ? 'Deleted forever' : `${ids.length} objects deleted forever`);
    } catch (e) {
      notifyError(e, 'Delete failed');
    } finally {
      setDeleting(false);
      setConfirm(null);
    }
  }

  const n = selectedRows.length;
  const actions = n > 0 && (
    <>
      <Button size="sm" onClick={() => restore(selectedRows)}>Restore {n} selected</Button>
      <Button size="sm" variant="danger" onClick={() => setConfirm({ ids: selectedRows.map((o) => o.id), title: titleOf(selectedRows[0]) })}>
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
            <table className="ui-table trash-table" aria-label="Objects in Trash">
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
                  <tr key={o.id} className="trash-item" data-selected={selected.has(o.id) || undefined}>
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
                        <Button variant="ghost" size="sm" onClick={() => setConfirm({ ids: [o.id], title: titleOf(o) })}>Delete forever</Button>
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
        open={confirm !== null}
        danger
        title={confirm?.ids.length === 1 ? `Delete “${confirm.title}” forever?` : `Delete ${confirm?.ids.length ?? 0} objects forever?`}
        message={`This also deletes ${confirm?.ids.length === 1 ? 'its' : 'their'} attached files. You can’t undo this.`}
        confirmLabel="Delete forever"
        busy={deleting}
        onConfirm={() => deleteForever(confirm.ids)}
        onCancel={() => setConfirm(null)}
      />
    </Page>
  );
}
