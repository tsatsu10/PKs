import { useState } from 'react';
import Banner from '../../components/ui/Banner';
import Button from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toaster';
import { useNotifyError } from '../../lib/useNotifyError';
import type { SaveQueue } from './save/saveQueue';

export const HISTORY_ANCHOR = 'version-history';

type Props = {
  queue: SaveQueue;
  onLoaded?: () => void;
  /** Opens the side panel's History tab (and the drawer below 1280 px). */
  onViewHistory: () => void;
};

/**
 * Shown when a save hit a newer revision (board 16's copy, inline and non-blocking: the queue
 * holds only the local text, so there is no side-by-side view). Autosave is paused until the
 * user picks a side; either way the other side's text is kept in version history.
 */
export default function ConflictBar({ queue, onLoaded, onViewHistory }: Props) {
  const [busy, setBusy] = useState(false);
  const notifyError = useNotifyError();
  const { addToast } = useToast() as { addToast: (type: string, message: string) => void };

  async function run(action: () => Promise<void>, done?: () => void) {
    setBusy(true);
    try {
      await action();
      done?.();
    } catch (err) {
      notifyError(err, 'Could not resolve the conflict');
    } finally {
      setBusy(false);
    }
  }

  const viewHistory = () => {
    onViewHistory();
    // The History tab renders on the next frame; then bring its list into view.
    requestAnimationFrame(() => document.getElementById(HISTORY_ANCHOR)?.scrollIntoView({ block: 'start' }));
  };

  return (
    <Banner
      tone="warning"
      className="conflict-bar"
      action={(
        <span className="conflict-bar-actions">
          <Button variant="primary" size="sm" disabled={busy} onClick={() => run(() => queue.keepMine())}>Keep mine</Button>
          <Button
            size="sm"
            disabled={busy}
            onClick={() => run(() => queue.loadTheirs(), () => { addToast('success', 'Your version was saved to history'); onLoaded?.(); })}
          >
            Take theirs
          </Button>
          <Button variant="ghost" size="sm" onClick={viewHistory}>View their version</Button>
        </span>
      )}
    >
      <strong>This object changed somewhere else. Nothing has been overwritten.</strong>
      <small>Whichever you pick, the other stays in version history.</small>
    </Banner>
  );
}
