import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Bell, BellOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNotifyError } from '../../lib/useNotifyError';
import {
  useUnreadCount,
  useNotificationsList,
  invalidateNotifications,
  markAllNotificationsRead,
  setNotificationRead,
} from '../../data/notifications';
import QueryError from '../../components/QueryError';
import Skeleton from '../../components/Skeleton';
import Button from '../../components/ui/Button';
import EmptyState from '../../components/ui/EmptyState';
import IconButton from '../../components/ui/IconButton';
import Popover from '../../components/ui/Popover';
import SegmentedControl from '../../components/ui/SegmentedControl';
import NotificationRow from './NotificationRow';
import './NotificationCenter.css';

type Filter = 'unread' | 'all';

/** The top bar bell (board 36): a 420 × 620 popover with the latest notifications. Desktop only, like the top bar. */
export default function NotificationCenter() {
  const { user } = useAuth() as { user: { id: string } | null };
  const userId = user?.id ?? null;
  const unread = useUnreadCount(userId).data ?? 0;
  return (
    <Popover
      label="Notifications"
      align="end"
      className="app-notifications"
      trigger={(p) => (
        <span className="app-notifications-bell">
          <IconButton
            {...p}
            label={`Notifications${unread > 0 ? `, ${unread} unread` : ''}`}
            icon={Bell}
            variant="secondary"
            aria-haspopup="dialog"
          />
          {unread > 0 && <span className="app-notifications-dot" aria-hidden="true" />}
        </span>
      )}
    >
      {(close) => <NotificationsPanel userId={userId} unread={unread} onClose={close} />}
    </Popover>
  );
}

function NotificationsPanel({ userId, unread, onClose }: { userId: string | null; unread: number; onClose: () => void }) {
  const queryClient = useQueryClient();
  const notifyError = useNotifyError();
  const [filter, setFilter] = useState<Filter>(unread > 0 ? 'unread' : 'all');
  const { rows, query } = useNotificationsList(userId, filter);

  async function markAllRead() {
    if (!userId) return;
    try {
      await markAllNotificationsRead(userId);
    } catch (err) {
      notifyError(err, 'Failed to mark all read');
      return;
    }
    await invalidateNotifications(queryClient);
  }

  // Opening a notification's object reads it.
  function opened(id: string, isUnread: boolean) {
    onClose();
    if (!userId || !isUnread) return;
    setNotificationRead(userId, id, true)
      .then(() => invalidateNotifications(queryClient))
      .catch((err) => notifyError(err, 'Failed to mark read'));
  }

  let body;
  if (query.error) body = <QueryError what="notifications" error={query.error} onRetry={() => query.refetch()} />;
  else if (query.isPending) body = <><Skeleton kind="row" /><Skeleton kind="row" /><Skeleton kind="row" /></>;
  else if (rows.length === 0) {
    body = filter === 'unread'
      ? <EmptyState icon={BellOff} title="No unread notifications" />
      : <EmptyState icon={BellOff} title="No notifications yet" description="Alerts and updates will appear here." />;
  } else {
    body = (
      <ul className="notification-list">
        {rows.map((n) => (
          <NotificationRow key={n.id} notification={n} linkToObject onOpen={() => opened(n.id, !n.read_at)} />
        ))}
      </ul>
    );
  }

  return (
    <>
      <div className="app-notifications-head">
        <h2 className="app-notifications-title">Notifications</h2>
        {unread > 0 && <Button variant="ghost" size="sm" onClick={markAllRead}>Mark all read</Button>}
      </div>
      <SegmentedControl
        label="Filter notifications"
        size="sm"
        value={filter}
        onChange={(v) => setFilter(v as Filter)}
        options={[{ value: 'unread', label: 'Unread', count: unread || undefined }, { value: 'all', label: 'All' }]}
      />
      <div className="app-notifications-list">{body}</div>
      <Link to="/notifications" className="app-notifications-all" onClick={onClose}>
        See all notifications <span aria-hidden="true">→</span>
      </Link>
    </>
  );
}
