import { useEffect, useState } from 'react';
import type { SaveState } from './save/saveQueue';
import type { CreateState } from '../../data/createObject';

type CreateStatus = CreateState['status'];

/** Edits typed into a new object wait for its insert; say that instead of "Saving…". */
function waitingText(status: SaveState['status'], create: CreateStatus): string | null {
  if (create === 'none') return null;
  // Nothing typed yet, and nothing on the server either: say nothing (a failed create has its own bar).
  if (status === 'idle') return '';
  if (status !== 'pending' && status !== 'saving') return null;
  return create === 'pending' ? 'Creating…' : 'Not saved: not created yet';
}

/** Board 38's copy. */
function saveIndicatorText({ status, message }: SaveState): string {
  switch (status) {
    case 'pending':
    case 'saving': return 'Saving…';
    case 'idle': // nothing waiting to be sent
    case 'saved': return '✓ Saved';
    case 'retrying': return 'Not saved: retrying';
    case 'offline': return 'Offline: saved on this device';
    case 'blocked': return `Not saved: ${message ?? 'try again later'}`;
    default: return ''; // a conflict shows the conflict bar
  }
}

/** " (in N s)" until `at`, ticking each second; nothing once it has passed. Keyed by `at`, so a new retry starts afresh. */
function RetryCountdown({ at }: { at: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.ceil((at - now) / 1000);
  return seconds > 0 ? <span aria-hidden="true"> (in {seconds} s)</span> : null;
}

type Props = {
  state: SaveState;
  create?: CreateStatus;
  /** The user can only view this object. */
  readOnly?: boolean;
  /**
   * The save queue has opened. Before that its state is a placeholder "idle", which would claim
   * "✓ Saved" while a restored local copy may still hold unsent edits: say nothing until then.
   */
  ready?: boolean;
};

/**
 * Autosave status, top right of the object header. The live region stays mounted so changes are
 * announced; the retry countdown is hidden from it, so it isn't read out every second.
 */
export default function SaveIndicator({ state, create = 'none', readOnly = false, ready = true }: Props) {
  const silent = !readOnly && !ready;
  const waiting = readOnly || silent ? null : waitingText(state.status, create);
  const text = readOnly ? 'View only' : silent ? '' : (waiting ?? saveIndicatorText(state));
  // Offline is kept on this device: its own (warning) look, not the danger one.
  const problem = !readOnly && !silent && (state.status === 'retrying' || state.status === 'blocked'
    || (waiting !== null && waiting !== '' && create === 'failed'));
  const modifier = readOnly ? 'read-only' : silent ? 'opening' : waiting !== null ? `create-${create}` : state.status;
  return (
    <span
      role="status"
      aria-live="polite"
      className={`save-indicator save-indicator--${modifier}${problem ? ' save-indicator--problem' : ''}`}
    >
      {text}
      {!readOnly && !silent && state.status === 'retrying' && state.retryAt !== undefined && (
        <RetryCountdown key={state.retryAt} at={state.retryAt} />
      )}
    </span>
  );
}
