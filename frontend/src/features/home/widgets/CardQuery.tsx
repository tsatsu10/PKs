import type { ReactNode } from 'react';
import { onlineManager } from '@tanstack/react-query';
import QueryError from '../../../components/QueryError';
import Skeleton from '../../../components/Skeleton';

export type CardQueryState<T> = {
  data: T | undefined;
  error: unknown;
  fetchStatus: 'idle' | 'fetching' | 'paused';
  refetch: () => unknown;
};

type Props<T> = {
  query: CardQueryState<T>;
  /** Names the data in the online error title ("Couldn't load <what>."). */
  what: string;
  children: (data: T) => ReactNode;
};

/**
 * One Home card's data: cached or fresh data renders; a failure (or, offline, a fetch paused with
 * nothing cached) shows the error in this card only; otherwise a skeleton.
 */
export default function CardQuery<T>({ query, what, children }: Props<T>) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.error || query.fetchStatus === 'paused') {
    const offline = !onlineManager.isOnline();
    return (
      <QueryError
        error={query.error}
        what={what}
        kind={offline ? 'offline' : undefined}
        onRetry={() => { void query.refetch(); }}
      />
    );
  }
  return <Skeleton kind="text" />;
}
