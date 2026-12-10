import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { subscribeToNotifications } from '../../data/notificationsRealtime';
import { invalidateNotifications } from '../../data/notifications';

/** Keeps the bell live: refetches notifications on each insert for the signed-in user. */
export function useNotificationsRealtime(userId: string | null): void {
  const client = useQueryClient();
  useEffect(() => {
    if (!userId) return;
    return subscribeToNotifications(userId, () => { void invalidateNotifications(client); });
  }, [userId, client]);
}
