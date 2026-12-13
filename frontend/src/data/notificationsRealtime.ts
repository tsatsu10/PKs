import { db } from './client';

let subscriptionSeq = 0;

/**
 * Calls `onInsert` whenever a notification row is inserted for this user. Returns the cleanup.
 * The channel name carries a per-subscription suffix: realtime-js's channel() returns an existing
 * channel for a topic already in use, and removeChannel is async, so a StrictMode re-mount would
 * otherwise get the old, already-subscribed channel and .on() would throw.
 * Channel errors and timeouts are ignored: TanStack's refetch on focus stays the fallback.
 */
export function subscribeToNotifications(userId: string, onInsert: () => void): () => void {
  const channel = db
    .channel(`notifications:${userId}:${++subscriptionSeq}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
      () => onInsert(),
    )
    .subscribe();
  return () => { void db.removeChannel(channel); };
}
