import { useState, type ChangeEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import { useToast } from '../../../components/ui/Toaster';
import { useAuth } from '../../../context/AuthContext';
import { OBJECT_TYPES } from '../../../constants';
import { invalidateObjectLists } from '../../../data/objects';
import { parseCsvRows } from '../../../lib/csv';
import { getErrorMessage } from '../../../lib/errors';
import { supabase } from '../../../lib/supabase';
import '../../../components/ui/Input.css';

type ImportItem = { title: string; content: string; type?: string };
type ImportMode = 'md' | 'csv';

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

/** Import objects from Markdown (## sections) or CSV. */
export default function ImportWizardSection() {
  const { user } = useAuth() as { user: { id: string } | null };
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [mode, setMode] = useState<ImportMode>('md');
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<{ created: number; failed: number; total: number } | null>(null);
  const [error, setError] = useState('');

  async function handleImport() {
    if (!user?.id) return;
    setError('');
    setResult(null);
    let items: ImportItem[] = [];
    if (file) {
      const raw = await file.text();
      items = mode === 'csv' ? parseCSV(raw) : parseMarkdown(raw);
    } else if (text.trim()) {
      items = mode === 'csv' ? parseCSV(text) : parseMarkdown(text);
    }
    if (items.length === 0) {
      setError('No items to import. Add Markdown sections (## Title) or a CSV with title/content columns.');
      return;
    }
    setImporting(true);
    let created = 0;
    let failed = 0;
    const BATCH_SIZE = 25;
    try {
      for (let i = 0; i < items.length; i += BATCH_SIZE) {
        const chunk = items.slice(i, i + BATCH_SIZE);
        const MAX_TITLE_LENGTH = 500;
        const MAX_CONTENT_LENGTH = 500_000;
        const rows = chunk.map((item) => ({
          user_id: user.id,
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
      }
      if (created > 0) await invalidateObjectLists();
      setResult({ created, failed, total: items.length });
      if (created > 0 && failed === 0) {
        addToast('success', `Imported ${created} object(s)`);
        navigate('/', { replace: true });
      } else if (created > 0) {
        addToast('success', `Imported ${created} of ${items.length} object(s) (${failed} failed)`);
        navigate('/', { replace: true });
      } else {
        const msg = 'Import failed. Check that you are signed in and try again.';
        setError(msg);
        addToast('error', msg);
      }
    } catch (e) {
      const msg = getErrorMessage(e, 'Import failed');
      setError(msg);
      addToast('error', msg);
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

  return (
    <div className="settings-section">
      <h2 className="settings-section-title">Import</h2>
      <p className="settings-desc">Import from Markdown (sections with ##) or CSV (columns: title, content, optional type).</p>

      <Card className="settings-card">
        <div className="import-mode">
          <label><input type="radio" name="mode" checked={mode === 'md'} onChange={() => setMode('md')} /> Markdown</label>
          <label><input type="radio" name="mode" checked={mode === 'csv'} onChange={() => setMode('csv')} /> CSV</label>
        </div>
        <div className="import-inputs">
          <label>
            <span className="ui-button ui-button--secondary ui-button--md">Choose file</span>
            <input type="file" accept=".md,.csv,.txt" onChange={onFileChange} className="import-file-input" />
          </label>
          <span className="settings-muted">or paste below</span>
          <textarea
            className="ui-input import-textarea"
            placeholder={mode === 'md' ? '## First note\nContent here...\n\n## Second note\n...' : 'title,content,type\nMy note,Content here,note'}
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={10}
            disabled={!!file}
          />
        </div>
        {error && <div className="ui-page-error" role="alert">{error}</div>}
        {result && (
          <p className="settings-muted">
            Created {result.created} of {result.total} object(s).{result.failed ? ` ${result.failed} failed.` : ''}
          </p>
        )}
        <Button variant="primary" onClick={handleImport} disabled={importing || (!text.trim() && !file)}>
          {importing ? 'Importing…' : 'Import'}
        </Button>
      </Card>

      <p className="settings-muted">
        <Link to="/">← Back to Dashboard</Link>
      </p>
    </div>
  );
}
