import { useState } from 'react';
import Button from '../../components/ui/Button';
import QueryError from '../../components/QueryError';
import { useToast } from '../../components/ui/Toaster';
import { formatRelativeTime } from '../../lib/relativeTime';
import { HISTORY_ANCHOR } from './ConflictBar';
import { PanelSection } from './SidePanel';
import type { VersionRow, PromptRun, PromptTemplate } from './types';

type Props = {
  /** The owner restores versions and sees the prompt runs; others see the last 10 versions. */
  isOwner: boolean;
  /** Owner and shared editors: "Save version". */
  canEdit: boolean;
  userId: string | undefined;
  versions: VersionRow[];
  versionsError: unknown;
  onRetryVersions: () => void;
  promptRuns: PromptRun[];
  promptTemplates: PromptTemplate[];
  runsError: unknown;
  onRetryRuns: () => void;
  restoreVersion: (v: VersionRow) => unknown;
  restoringVersion: string | null;
  saveVersion: () => unknown;
  savingVersion: boolean;
};

/**
 * The History tab (board 13): "Version history" with Save version, a row per version (dot, author,
 * relative time), and for the selected one "Restore version N" and "Copy text"; then the owner's
 * recent prompt runs. The section's id is the conflict bar's anchor.
 */
export default function History({
  isOwner, canEdit, userId, versions, versionsError, onRetryVersions, promptRuns, promptTemplates, runsError, onRetryRuns,
  restoreVersion, restoringVersion, saveVersion, savingVersion,
}: Props) {
  const { addToast } = useToast() as { addToast: (type: string, message: string) => void };
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const rows = isOwner ? versions : versions.slice(0, 10);
  const selected = rows.find((v) => v.id === selectedId) ?? rows[0];
  const author = (v: VersionRow) => (!v.edited_by ? null : v.edited_by === userId ? 'You' : 'Someone else');
  const copy = (v: VersionRow) => {
    // Without a clipboard (an insecure context) writeText would throw before any promise exists.
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(v.content ?? v.title ?? ''))
      .then(() => addToast('success', 'Copied to clipboard'))
      .catch(() => addToast('error', 'Copy failed'));
  };
  const runName = (r: PromptRun) => (r.prompt_template_id ? (promptTemplates.find((t) => t.id === r.prompt_template_id)?.name ?? 'Prompt') : 'Custom');

  return (
    <>
      <PanelSection
        id={HISTORY_ANCHOR}
        title="Version history"
        actions={canEdit ? <Button size="sm" onClick={saveVersion} loading={savingVersion}>Save version</Button> : null}
      >
        {versionsError ? (
          <QueryError what="version history" error={versionsError} onRetry={onRetryVersions} />
        ) : rows.length === 0 ? (
          <p className="detail-empty">No previous versions yet.</p>
        ) : (
          <>
            <ul className="object-versions">
              {rows.map((v) => (
                <li key={v.id}>
                  <button type="button" className="object-version" aria-pressed={v.id === selected?.id} onClick={() => setSelectedId(v.id)}>
                    <span className="object-version-dot" aria-hidden="true" />
                    <span className="object-version-name">{`Version ${v.version}`}</span>
                    {' '}
                    <span className="object-version-meta">{[author(v), formatRelativeTime(v.created_at)].filter(Boolean).join(' · ')}</span>
                  </button>
                </li>
              ))}
            </ul>
            {selected && (
              <div className="object-version-actions">
                {isOwner && (
                  <Button variant="primary" onClick={() => restoreVersion(selected)} loading={restoringVersion === selected.id}>
                    {`Restore version ${selected.version}`}
                  </Button>
                )}
                <Button onClick={() => copy(selected)}>Copy text</Button>
              </div>
            )}
          </>
        )}
      </PanelSection>
      {isOwner && (
        <PanelSection title="Recent runs">
          {runsError ? (
            <QueryError what="prompt runs" error={runsError} onRetry={onRetryRuns} />
          ) : promptRuns.length === 0 ? (
            <p className="detail-empty">No runs yet.</p>
          ) : (
            <ul className="object-runs">
              {promptRuns.slice(0, 5).map((r) => (
                <li key={r.id}>{`${runName(r)} · ${formatRelativeTime(r.created_at)}`}</li>
              ))}
            </ul>
          )}
        </PanelSection>
      )}
    </>
  );
}
