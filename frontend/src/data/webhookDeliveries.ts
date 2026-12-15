import { useQuery } from '@tanstack/react-query';
import { db } from './client';
import { qk } from './keys';
import { unwrap } from './unwrap';

export type DeliveryStatus = 'pending' | 'delivering' | 'delivered' | 'failed' | 'cancelled';
export type DeliveryRow = {
  id: string;
  event: string;
  status: DeliveryStatus;
  attempts: number;
  last_status: number | null;
  last_error: string | null;
  created_at: string;
  delivered_at: string | null;
};
type DeliveryQueryRow = DeliveryRow & { next_attempt_at: string | null };

const DELIVERY_COLS = 'id, event, status, attempts, next_attempt_at, last_status, last_error, created_at, delivered_at';
const POLL_MS = 3000;
const SOON_MS = 60_000;

/** True while some row is about to change: being sent, never tried, or due for a retry within a minute. */
function aboutToChange(rows: DeliveryQueryRow[] | undefined): boolean {
  if (!rows) return false;
  const now = Date.now();
  return rows.some((r) => r.status === 'delivering'
    || (r.status === 'pending' && (r.attempts === 0
      || (!!r.next_attempt_at && new Date(r.next_attempt_at).getTime() - now <= SOON_MS))));
}

/** The 20 newest deliveries of one webhook. Polls only while a row is about to change. */
export const useWebhookDeliveries = (integrationId: string | null) => useQuery({
  queryKey: qk.integrations.deliveries(integrationId ?? ''),
  enabled: !!integrationId,
  staleTime: 0, // the app default (30 s) would show a cached log without a just-queued test
  queryFn: async () => (unwrap(await db.from('webhook_deliveries').select(DELIVERY_COLS)
    .eq('integration_id', integrationId as string).order('created_at', { ascending: false }).limit(20)) ?? []) as DeliveryQueryRow[],
  refetchInterval: (query) => (aboutToChange(query.state.data) ? POLL_MS : false),
});

/** Queue a ping for one webhook. Throws the server's message (off, too many tests, not yours). */
export async function sendTestWebhook(integrationId: string): Promise<void> {
  unwrap(await db.rpc('send_test_webhook', { p_integration_id: integrationId }));
}
