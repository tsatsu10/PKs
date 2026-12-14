import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { SkeletonList } from '../components/Skeleton';
import QueryError from '../components/QueryError';
import LoadMore from '../components/LoadMore';
import { useNotifyError } from '../lib/useNotifyError';
import {
  useNotificationsList,
  invalidateNotifications,
  setNotificationRead,
  markAllNotificationsRead,
} from '../data/notifications';
import { qk } from '../data/keys';
import NotificationRow from '../features/shell/NotificationRow';
import Button, { ButtonLink } from '../components/ui/Button';
import Page from '../components/ui/Page';
import SegmentedControl from '../components/ui/SegmentedControl';
import './Notifications.css';

const FILTERS = [{ value: 'all', label: 'All' }, { value: 'unread', label: 'Unread' }];

export default function Notifications() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const notifyError = useNotifyError();
  const [filter, setFilter] = useState('all'); // all | unread
  const { rows: list, query, patchRow } = useNotificationsList(user?.id ?? null, filter);
  const loading = query.isPending;

  async function setRead(id, read) {
    if (!user?.id) return;
    let readAt;
    try {
      readAt = await setNotificationRead(user.id, id, read);
    } catch (err) {
      notifyError(err, 'Failed to update notification');
      return;
    }
    patchRow(id, { read_at: readAt });
    queryClient.invalidateQueries({ queryKey: qk.notifications.unreadCount() });
  }

  async function markAllRead() {
    if (!user?.id) return;
    try {
      await markAllNotificationsRead(user.id);
    } catch (err) {
      notifyError(err, 'Failed to update notification');
      return;
    }
    invalidateNotifications(queryClient);
  }

  return (
    <Page
      title="Notifications"
      width="narrow"
      className="notifications-page"
      actions={list.some((n) => !n.read_at) ? <Button onClick={markAllRead}>Mark all read</Button> : null}
    >
      <div className="notifications-toolbar">
        <SegmentedControl label="Filter notifications" value={filter} onChange={setFilter} options={FILTERS} />
      </div>
      {loading ? (
        <div className="notifications-status" role="status" aria-live="polite">
          <SkeletonList lines={6} />
        </div>
      ) : query.error ? (
        <QueryError what="notifications" error={query.error} onRetry={() => query.refetch()} />
      ) : list.length === 0 ? (
        <p className="notifications-status" role="status">{filter === 'unread' ? 'No unread notifications.' : 'No notifications.'}</p>
      ) : (
        <>
          <ul className="notification-list">
            {list.map((n) => (
              <NotificationRow
                key={n.id}
                notification={n}
                actions={(
                  <>
                    {n.related_type === 'knowledge_object' && n.related_id && (
                      <ButtonLink to={`/objects/${n.related_id}`} size="sm">View object</ButtonLink>
                    )}
                    {n.related_type === 'integration' && (
                      <ButtonLink to="/settings/integrations" size="sm">View webhooks</ButtonLink>
                    )}
                    {n.read_at ? (
                      <Button size="sm" onClick={() => setRead(n.id, false)}>Mark unread</Button>
                    ) : (
                      <Button size="sm" onClick={() => setRead(n.id, true)}>Mark read</Button>
                    )}
                  </>
                )}
              />
            ))}
          </ul>
          <LoadMore query={query} />
        </>
      )}
    </Page>
  );
}
