import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import { useAuth } from '../../../context/AuthContext';
import { fetchOwnObjectsForExport, fetchAccountExtras } from '../../../data/exports';
import { downloadBlob } from '../../../lib/download';
import { getErrorMessage } from '../../../lib/errors';
import { getExportIncludeFromTemplate, buildObjectMarkdown } from '../../../lib/export';
import { reportError } from '../../../lib/reportError';
import { SETTINGS_SECTIONS } from '../../shell/routeMeta';

/** The browser's install prompt (Chromium's beforeinstallprompt; not in the DOM typings). */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** Export & backup, Install app, and the way to the import wizard. */
export default function DataSection() {
  const { user } = useAuth() as { user: { id: string } | null };
  const [backupLoading, setBackupLoading] = useState(false);
  const [backupError, setBackupError] = useState('');
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as InstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  useEffect(() => {
    if (window.matchMedia('(display-mode: standalone)').matches || (window.navigator as Navigator & { standalone?: boolean }).standalone) setInstalled(true);
  }, []);

  async function handleInstallClick() {
    if (!installPrompt) return;
    installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === 'accepted') setInstalled(true);
    setInstallPrompt(null);
  }

  /** Full account export: objects, journal, paste bin, domains, tags as one JSON. */
  async function downloadFullAccountData() {
    if (!user) return;
    setBackupError('');
    setBackupLoading(true);
    try {
      const [objects, extras] = await Promise.all([
        fetchOwnObjectsForExport(user.id),
        fetchAccountExtras(user.id),
      ]);
      const exported_at = new Date().toISOString();
      const journal_entries = extras.journal_entries;
      const paste_bin = extras.paste_bin;
      const domains = extras.domains;
      const tags = extras.tags;
      const CHUNK = 50;
      const parts = [
        '{"exported_at":"', exported_at, '","version":1,"objects":[',
      ];
      for (let i = 0; i < objects.length; i += CHUNK) {
        const chunk = objects.slice(i, i + CHUNK);
        chunk.forEach((o, j) => {
          if (i + j > 0) parts.push(',');
          parts.push(JSON.stringify(o, null, 2));
        });
        if (i + CHUNK < objects.length) await new Promise((r) => setTimeout(r, 0));
      }
      parts.push(
        '],"journal_entries":', JSON.stringify(journal_entries, null, 2),
        ',"paste_bin":', JSON.stringify(paste_bin, null, 2),
        ',"domains":', JSON.stringify(domains, null, 2),
        ',"tags":', JSON.stringify(tags, null, 2),
        '}',
      );
      const blob = new Blob([parts.join('')], { type: 'application/json' });
      downloadBlob(blob, `pks-my-data-${new Date().toISOString().slice(0, 10)}.json`);
    } catch (err) {
      reportError(err);
      setBackupError(getErrorMessage(err, 'Export failed'));
    } finally {
      setBackupLoading(false);
    }
  }

  async function downloadBackupJson() {
    if (!user) return;
    setBackupError('');
    setBackupLoading(true);
    try {
      const normalized = await fetchOwnObjectsForExport(user.id);
      const exported_at = new Date().toISOString();
      const CHUNK = 50;
      const parts = ['{"exported_at":"', exported_at, '","objects":['];
      for (let i = 0; i < normalized.length; i += CHUNK) {
        const chunk = normalized.slice(i, i + CHUNK);
        chunk.forEach((o, j) => {
          if (i + j > 0) parts.push(',');
          parts.push(JSON.stringify(o, null, 2));
        });
        if (i + CHUNK < normalized.length) await new Promise((r) => setTimeout(r, 0));
      }
      parts.push(']}');
      const blob = new Blob([parts.join('')], { type: 'application/json' });
      downloadBlob(blob, `pks-backup-${new Date().toISOString().slice(0, 10)}.json`);
    } catch (err) {
      reportError(err);
      setBackupError(getErrorMessage(err, 'Export failed'));
    } finally {
      setBackupLoading(false);
    }
  }

  async function downloadBackupMarkdownZip() {
    if (!user) return;
    setBackupError('');
    setBackupLoading(true);
    try {
      const objs = await fetchOwnObjectsForExport(user.id);
      const include = getExportIncludeFromTemplate('full', { includeLinks: false });
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      objs.forEach((o, i) => {
        const md = buildObjectMarkdown(o, include);
        const safeTitle = String(o.title || 'untitled').replace(/[<>:"/\\|?*]/g, '_').slice(0, 80);
        zip.file(`${String(i + 1).padStart(3, '0')}-${safeTitle}.md`, md);
      });
      const blob = await zip.generateAsync({ type: 'blob' });
      downloadBlob(blob, `pks-backup-${new Date().toISOString().slice(0, 10)}.zip`);
    } catch (err) {
      reportError(err);
      setBackupError(getErrorMessage(err, 'Export failed'));
    } finally {
      setBackupLoading(false);
    }
  }

  return (
    <div className="settings-section">
      <h2 className="settings-section-title">{SETTINGS_SECTIONS.data}</h2>

      <Card as="section" title="Export & backup" className="settings-card">
        <p className="settings-desc">Download your data as a portable backup. &quot;Download my data&quot; includes knowledge objects, journal entries, paste bin, domains, and tags in one JSON file.</p>
        {backupError && <div className="ui-page-error" role="alert">{backupError}</div>}
        <div className="settings-actions">
          <Button variant="primary" onClick={downloadFullAccountData} disabled={backupLoading}>
            {backupLoading ? 'Preparing…' : 'Download my data (full JSON)'}
          </Button>
          <Button onClick={downloadBackupJson} disabled={backupLoading}>
            {backupLoading ? 'Preparing…' : 'Objects only (JSON)'}
          </Button>
          <Button onClick={downloadBackupMarkdownZip} disabled={backupLoading}>
            {backupLoading ? 'Preparing…' : 'Objects as Markdown (ZIP)'}
          </Button>
        </div>
      </Card>

      <Card as="section" title="Install app" className="settings-card">
        <p className="settings-desc">Install PKS on your device for quick access. The app caches assets for faster loads and basic offline support when installed.</p>
        {installPrompt && !installed && (
          <Button variant="primary" onClick={handleInstallClick}>
            Install PKS app
          </Button>
        )}
        {installed && <p className="settings-muted">PKS is installed.</p>}
        {!installPrompt && !installed && <p className="settings-muted">Install prompt not available (e.g. already installed or not supported).</p>}
      </Card>

      <Card as="section" title="Import" className="settings-card">
        <p className="settings-desc">Bring in notes from Markdown (sections with ##) or CSV (columns: title, content, optional type).</p>
        <Link to="/settings/data/import" className="settings-link">Import notes <ArrowRight size={14} aria-hidden="true" /></Link>
      </Card>
    </div>
  );
}
