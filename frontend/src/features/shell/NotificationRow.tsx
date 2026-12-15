import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlarmClock, Bell, Download, FilePlus, Sparkles, TriangleAlert, type LucideIcon } from 'lucide-react';
import type { NotificationRow as Notification } from '../../data/notifications';
import { formatRelativeTime } from '../../lib/relativeTime';
import './NotificationCenter.css';

const ICONS: Record<string, LucideIcon> = {
  export_completed: Download,
  prompt_saved: Sparkles,
  reminder_due: AlarmClock,
  webhook_failing: TriangleAlert,
  // Rows written before the server took over notifications.
  object_created: FilePlus,
  prompt_completed: Sparkles,
};

export interface NotificationRowProps {
  notification: Notification;
  /** The row itself links to its object (the popover). Otherwise the caller passes a link in `actions`. */
  linkToObject?: boolean;
  onOpen?: () => void;
  actions?: ReactNode;
}

/** One notification (boards 36 and M18): icon tile, title, body, relative time, and the unread dot and tint. */
export default function NotificationRow({ notification: n, linkToObject = false, onOpen, actions }: NotificationRowProps) {
  const unread = !n.read_at;
  const Icon = ICONS[n.type] ?? Bell;
  const content = (
    <>
      <span className="notification-row-icon" aria-hidden="true"><Icon size={16} /></span>
      <span className="notification-row-text">
        {unread && <span className="ui-visually-hidden">Unread: </span>}
        <span className="notification-row-title">{n.title}</span>
        {n.body && <span className="notification-row-body">{n.body}</span>}
      </span>
      <span className="notification-row-meta">
        <time dateTime={n.created_at} title={new Date(n.created_at).toLocaleString()}>{formatRelativeTime(n.created_at)}</time>
        {unread && <span className="notification-row-dot" aria-hidden="true" />}
      </span>
    </>
  );
  const href = !linkToObject ? null
    : n.related_type === 'knowledge_object' && n.related_id ? `/objects/${n.related_id}`
    : n.related_type === 'integration' ? '/settings/integrations'
    : null;
  return (
    <li className={`notification-row${unread ? ' notification-row--unread' : ''}`}>
      {href ? (
        <Link to={href} className="notification-row-main" onClick={onOpen}>{content}</Link>
      ) : (
        <div className="notification-row-main">{content}</div>
      )}
      {actions && <div className="notification-row-actions">{actions}</div>}
    </li>
  );
}
