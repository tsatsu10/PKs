import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Download, Upload, X } from 'lucide-react';
import QueryError from '../../components/QueryError';
import Button from '../../components/ui/Button';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import IconButton from '../../components/ui/IconButton';
import ProgressBar from '../../components/ui/ProgressBar';
import { formatBytes } from '../../lib/formatBytes';
import { ATTACHMENT_ACCEPT, MAX_FILE_BYTES } from '../../lib/storage';
import type { useAttachments } from './hooks/useAttachments';
import type { FileRow } from './types';

type Props = {
  isOwner: boolean;
  files: FileRow[];
  error: unknown;
  onRetry: () => void;
  attachments: Pick<ReturnType<typeof useAttachments>, 'uploads' | 'attach' | 'dismissUpload' | 'download' | 'detach'>;
};

const ext = (name: string) => (name.includes('.') ? name.split('.').pop()!.slice(0, 4).toUpperCase() : 'FILE');

/**
 * The Files tab (board 18): the owner's drop zone, then a row per file (extension tile, name, size,
 * Download and, for the owner, Remove after a confirmation), per upload (progress) and per failed
 * upload (an alert with Dismiss).
 */
export default function Attachments({ isOwner, files, error, onRetry, attachments }: Props) {
  const { uploads, attach, dismissUpload, download, detach } = attachments;
  const [dragging, setDragging] = useState(false);
  const [removing, setRemoving] = useState<FileRow | null>(null);
  // Once a removed file's row is gone, focus its neighbour: the next row, else the previous one,
  // else the file input (removing is the owner's, so the drop zone is there).
  const listRef = useRef<HTMLUListElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const removed = useRef<{ id: string; index: number } | null>(null);
  useEffect(() => {
    const r = removed.current;
    if (!r || files.some((f) => f.id === r.id)) return;
    removed.current = null;
    const i = Math.min(r.index, files.length - 1);
    const neighbour = i >= 0 ? listRef.current?.children[i]?.querySelector('button') : null;
    (neighbour ?? inputRef.current)?.focus();
  }, [files]);
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void attach(Array.from(e.dataTransfer.files));
  };
  if (error) return <QueryError what="attachments" error={error} onRetry={onRetry} />;
  const tile = (name: string) => <span className="object-file-ext" aria-hidden="true">{ext(name)}</span>;
  return (
    <>
      {isOwner && (
        <div
          className={`object-files-drop${dragging ? ' is-dragging' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <Upload size={20} aria-hidden="true" />
          <label className="object-files-browse">
            Drop files or <span className="object-files-browse-link">browse</span>
            <input ref={inputRef} type="file" multiple accept={ATTACHMENT_ACCEPT} className="ui-visually-hidden"
              onChange={(e) => { const picked = Array.from(e.target.files ?? []); e.target.value = ''; void attach(picked); }} />
          </label>
          <p className="object-files-hint">{`PDF, DOCX, TXT · up to ${formatBytes(MAX_FILE_BYTES)}`}</p>
        </div>
      )}
      {files.length === 0 && uploads.length === 0 ? (
        <p className="detail-empty">{isOwner ? 'No files yet.' : 'No attachments.'}</p>
      ) : (
        <ul ref={listRef} className="object-files">
          {files.map((f) => (
            <li key={f.id} className="object-file">
              {tile(f.filename)}
              <div className="object-file-text">
                <span className="object-file-name">{f.filename}</span>
                {f.size_bytes != null && <span className="object-file-meta">{formatBytes(f.size_bytes)}</span>}
              </div>
              <IconButton label={`Download ${f.filename}`} icon={Download} iconSize={16} onClick={() => download(f)} />
              {isOwner && <IconButton label={`Remove ${f.filename}`} icon={X} iconSize={16} onClick={() => setRemoving(f)} />}
            </li>
          ))}
          {uploads.map((u) => (
            <li key={u.key} className={`object-file${u.error ? ' object-file--error' : ''}`}>
              {tile(u.name)}
              <div className="object-file-text">
                <span className="object-file-name">{u.name}</span>
                {u.error ? (
                  <p role="alert" className="object-file-error">{u.error}</p>
                ) : (
                  <>
                    <span className="object-file-meta">Uploading…</span>
                    <ProgressBar label={`Uploading ${u.name}`} />
                  </>
                )}
              </div>
              {u.error && <Button size="sm" variant="ghost" aria-label={`Dismiss ${u.name}`} onClick={() => dismissUpload(u.key)}>Dismiss</Button>}
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={!!removing}
        title={`Remove “${removing?.filename ?? ''}”?`}
        message="It comes off this object. You can undo right after."
        confirmLabel="Remove"
        danger
        onConfirm={() => {
          if (removing) {
            removed.current = { id: removing.id, index: files.indexOf(removing) };
            void detach(removing.id);
          }
          setRemoving(null);
        }}
        onCancel={() => setRemoving(null)}
      />
    </>
  );
}
