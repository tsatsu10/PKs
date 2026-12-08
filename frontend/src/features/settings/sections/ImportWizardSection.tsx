import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Field from '../../../components/ui/Field';
import { Textarea } from '../../../components/ui/Input';
import ProgressBar from '../../../components/ui/ProgressBar';
import RadioGroup from '../../../components/ui/Radio';
import { useAuth } from '../../../context/AuthContext';
import { OBJECT_TYPES, formatObjectTypeLabel } from '../../../constants';
import { invalidateObjectLists } from '../../../data/objects';
import { parseCsvRows } from '../../../lib/csv';
import { getErrorMessage } from '../../../lib/errors';
import { supabase } from '../../../lib/supabase';
import '../../../components/ui/Table.css';

type ImportItem = { title: string; content: string; type?: string };
type ImportMode = 'md' | 'csv';

const STEPS = ['Source', 'Upload', 'Preview', 'Import'] as const;
const STEP_TITLES = ['Choose a source', 'Upload or paste', 'Preview', 'Import'];
const PREVIEW_ROWS = 10;

/** Allowlist: coerce type to a valid knowledge_object_type or 'note'. */
function normalizeImportType(value: unknown) {
  if (!value || typeof value !== 'string') return 'note';
  const v = value.trim().toLowerCase().replace(/\s+/g, '_');
  return OBJECT_TYPES.includes(v) ? v : 'note';
}

function parseMarkdown(text: string): ImportItem[] {
  const items: ImportItem[] = [];
  const blocks = text.split(/(?=^##\s)/m).filter((b) => b.trim());
  for (const block of blocks) {
    const firstLine = block.indexOf('\n');
    let title = firstLine === -1 ? block.trim() : block.slice(0, firstLine).trim();
    const content = firstLine === -1 ? '' : block.slice(firstLine + 1).trim();
    if (title.startsWith('## ')) title = title.slice(3).trim();
    if (!title) title = content.slice(0, 60) || 'Untitled';
    items.push({ title, content });
  }
  if (items.length === 0 && text.trim()) {
    const lines = text.trim().split('\n');
    const title = lines[0]?.slice(0, 200) || 'Imported';
    const content = lines.slice(1).join('\n').trim() || lines[0] || '';
    items.push({ title, content });
  }
  return items;
}

function parseCSV(text: string): ImportItem[] {
  const rows: string[][] = parseCsvRows(text.trim());
  if (rows.length < 2) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const titleIdx = header.findIndex((h) => h === 'title' || h === 'name');
  const contentIdx = header.findIndex((h) => h === 'content' || h === 'body' || h === 'text');
  const typeIdx = header.findIndex((h) => h === 'type');
  if (titleIdx === -1 && contentIdx === -1) return [];
  const items: ImportItem[] = [];
  for (let i = 1; i < rows.length; i++) {
    const cells = rows[i].map((c) => c.trim());
    const title = titleIdx >= 0 ? (cells[titleIdx] || '') : (cells[contentIdx]?.slice(0, 200) || 'Imported');
    const content = contentIdx >= 0 ? (cells[contentIdx] || '') : '';
    const rawType = typeIdx >= 0 && cells[typeIdx] ? cells[typeIdx] : 'note';
    if (title || content) items.push({ title: title || 'Untitled', content, type: normalizeImportType(rawType) });
  }
  return items;
}

/**
 * Inserts in batches of 25. A failed first batch throws; a later failed batch counts as failed.
 * `onBatch` gets the number of items handled so far.
 */
async function insertItems(userId: string, items: ImportItem[], onBatch: (done: number) => void) {
  let created = 0;
  let failed = 0;
  const BATCH_SIZE = 25;
  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    const chunk = items.slice(i, i + BATCH_SIZE);
    const MAX_TITLE_LENGTH = 500;
    const MAX_CONTENT_LENGTH = 500_000;
    const rows = chunk.map((item) => ({
      user_id: userId,
      type: normalizeImportType(item.type),
      title: (item.title || '').slice(0, MAX_TITLE_LENGTH),
      content: (item.content || '').slice(0, MAX_CONTENT_LENGTH) || null,
      summary: null,
      source: null,
    }));
    const { error: err } = await supabase.from('knowledge_objects').insert(rows);
    if (err) {
      failed += chunk.length;
      if (created === 0 && i === 0) {
        throw err;
      }
    } else {
      created += chunk.length;
    }
    onBatch(created + failed);
  }
  return { created, failed };
}

const notes = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'note' : 'notes'}`;

/** Import objects from Markdown (## sections) or CSV: Source → Upload → Preview → Import. */
export default function ImportWizardSection() {
  const { user } = useAuth() as { user: { id: string } | null };
  const [step, setStep] = useState(0);
  const [mode, setMode] = useState<ImportMode | ''>('');
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [items, setItems] = useState<ImportItem[]>([]);
  const [importing, setImporting] = useState(false);
  const [done, setDone] = useState(0);
  const [result, setResult] = useState<{ created: number; failed: number; total: number } | null>(null);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  // After Next or Back, move focus to the new step's heading so it is announced.
  useEffect(() => {
    if (moved.current) headingRef.current?.focus();
  }, [step]);

  function go(to: number) {
    moved.current = true;
    setError('');
    setStep(to);
  }

  async function toPreview() {
    let parsed: ImportItem[] = [];
    if (file) {
      try {
        const raw = await file.text();
        parsed = mode === 'csv' ? parseCSV(raw) : parseMarkdown(raw);
      } catch (e) {
        setError(getErrorMessage(e, 'Could not read the file'));
        return;
      }
    } else if (text.trim()) {
      parsed = mode === 'csv' ? parseCSV(text) : parseMarkdown(text);
    }
    if (parsed.length === 0) {
      setError('No items to import. Add Markdown sections (## Title) or a CSV with title/content columns.');
      return;
    }
    setItems(parsed);
    go(2);
  }

  async function handleImport() {
    if (!user?.id) return;
    go(3);
    setResult(null);
    setDone(0);
    setImporting(true);
    try {
      const { created, failed } = await insertItems(user.id, items, setDone);
      if (created > 0) await invalidateObjectLists();
      setResult({ created, failed, total: items.length });
      if (created === 0) setError('Import failed. Check that you are signed in and try again.');
    } catch (e) {
      setError(getErrorMessage(e, 'Import failed'));
    } finally {
      setImporting(false);
    }
  }

  function onFileChange(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    setFile(f || null);
    setText('');
    if (f) {
      const ext = (f.name || '').toLowerCase();
      setMode(ext.endsWith('.csv') ? 'csv' : 'md');
    }
  }

  function removeFile() {
    setFile(null);
    if (fileRef.current) fileRef.current.value = '';
  }

  const hasContent = !!file || !!text.trim();
  const failedImport = step === 3 && !importing && !!error;
  const showBack = (step === 1 || step === 2 || failedImport);

  return (
    <div className="settings-section">
      <h2 className="settings-section-title">Import</h2>
      <ol className="import-steps" aria-label="Import steps">
        {STEPS.map((label, i) => (
          <li key={label} className={i < step ? 'is-done' : undefined} aria-current={i === step ? 'step' : undefined}>
            <span className="import-step-mark" aria-hidden="true">{i < step ? <Check size={14} /> : i + 1}</span>
            {label}
            {i < step && <span className="ui-visually-hidden"> (done)</span>}
          </li>
        ))}
      </ol>

      <Card className="settings-card import-panel">
        <h3 ref={headingRef} tabIndex={-1} className="ui-card-title">{STEP_TITLES[step]}</h3>

        {step === 0 && (
          <>
            <RadioGroup
              legend="Source"
              name="import-source"
              value={mode}
              onChange={(v) => setMode(v as ImportMode)}
              options={[{ value: 'md', label: 'Markdown' }, { value: 'csv', label: 'CSV' }]}
            />
            <p className="settings-muted">Markdown: one note per ## section. CSV: columns title, content and an optional type.</p>
          </>
        )}

        {step === 1 && (
          <>
            <input ref={fileRef} type="file" accept=".md,.csv,.txt" onChange={onFileChange} hidden />
            <div className="settings-actions">
              <Button onClick={() => fileRef.current?.click()}>Choose file</Button>
              {file && (
                <>
                  <span className="settings-row-name">{file.name}</span>
                  <Button variant="ghost" size="sm" onClick={removeFile}>Remove file</Button>
                </>
              )}
            </div>
            <Field label="Paste text" hint={file ? 'Remove the file to paste instead.' : undefined}>
              {(ids) => (
                <Textarea
                  id={ids.id}
                  aria-describedby={ids.describedBy}
                  className="import-textarea"
                  placeholder={mode === 'csv' ? 'title,content,type\nMy note,Content here,note' : '## First note\nContent here...\n\n## Second note\n...'}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  rows={10}
                  disabled={!!file}
                />
              )}
            </Field>
          </>
        )}

        {step === 2 && (
          <>
            <p className="import-count">{notes(items.length)} found</p>
            <table className="ui-table import-preview">
              <thead><tr><th scope="col">Title</th><th scope="col">Type</th></tr></thead>
              <tbody>
                {items.slice(0, PREVIEW_ROWS).map((item, i) => (
                  <tr key={i}><td>{item.title}</td><td>{formatObjectTypeLabel(normalizeImportType(item.type))}</td></tr>
                ))}
              </tbody>
            </table>
            {items.length > PREVIEW_ROWS && <p className="settings-muted">Showing the first {PREVIEW_ROWS}.</p>}
          </>
        )}

        {step === 3 && (
          <>
            {importing && <ProgressBar label="Importing" value={(done / items.length) * 100} valueText={`${done} of ${items.length}`} />}
            {result && result.created > 0 && (
              <div role="status">
                <p className="import-count">Created {result.created} of {notes(result.total)}.{result.failed ? ` ${result.failed} failed.` : ''}</p>
                <Link className="settings-link" to="/objects">Go to All objects</Link>
              </div>
            )}
          </>
        )}

        {error && <div className="ui-page-error" role="alert">{error}</div>}
      </Card>

      {(showBack || step < 3) && (
        <div className="import-footer">
          {showBack && <Button onClick={() => go(failedImport ? 2 : step - 1)}>Back</Button>}
          {step < 2 && (
            <Button variant="primary" disabled={step === 0 ? !mode : !hasContent} onClick={step === 0 ? () => go(1) : toPreview}>Next</Button>
          )}
          {step === 2 && <Button variant="primary" onClick={handleImport}>Import {notes(items.length)}</Button>}
        </div>
      )}
    </div>
  );
}
