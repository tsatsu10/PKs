import { onlineManager } from '@tanstack/react-query';
import { Lock, RotateCcw, WifiOff, X, type LucideIcon } from 'lucide-react';
import { getErrorMessage } from '../lib/errors';
import './QueryError.css';

export type QueryErrorKind = 'offline' | 'permission' | 'server' | 'conflict';

/** Board 38 copy (final). */
const KINDS: Record<QueryErrorKind, { icon: LucideIcon; title: string; body: string; action: string }> = {
  offline: { icon: WifiOff, title: 'You’re offline', body: 'Showing what’s saved on this device.', action: 'Retry' },
  permission: { icon: Lock, title: 'You don’t have access', body: 'Ask the owner to share it with you.', action: 'Go back' },
  server: { icon: X, title: 'Something went wrong on our side', body: 'Try again in a moment.', action: 'Retry' },
  conflict: { icon: RotateCcw, title: 'Changed somewhere else', body: 'Reload to see the latest version.', action: 'Reload' },
};

type Props = {
  error: unknown;
  /** Retry, and Reload for a conflict. Permission's "Go back" goes back in history. */
  onRetry?: () => void;
  what?: string;
  /** Without it: offline while the browser is offline, else server. */
  kind?: QueryErrorKind;
};

/**
 * Inline load error with an action, so a failed fetch never looks like an empty list (R9, R10).
 * Given `kind`, it shows that state's copy. Without it, `what` names the title ("Couldn't load tags.")
 * and the error's plain message is the body.
 */
export default function QueryError({ error, onRetry, what, kind }: Props) {
  const k = kind ?? (onlineManager.isOnline() ? 'server' : 'offline');
  const { icon: Icon, title, body, action } = KINDS[k];
  const onAction = k === 'permission' ? () => window.history.back() : onRetry;
  return (
    <div className={`query-error query-error--${k}`} role="alert">
      <Icon size={20} aria-hidden="true" className="query-error-icon" />
      <div className="query-error-text">
        <p className="query-error-title">{what && !kind ? `Couldn't load ${what}.` : title}</p>{' '}
        <p className="query-error-message">{kind || error == null ? body : getErrorMessage(error)}</p>
        {onAction && (
          <button type="button" className="query-error-action" onClick={onAction}>{action}</button>
        )}
      </div>
    </div>
  );
}
