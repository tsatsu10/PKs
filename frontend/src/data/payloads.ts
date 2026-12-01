import type { SearchPayload } from './keys';
import { buildRpcPayload, createEmptyFiltersOverride, resolveSearchRpcFilters } from '../hooks/useDashboardSearch';

/**
 * The search RPC payload with every filter cleared: All objects with no filters, newest first.
 * The same value (and so the same cache entry) the dashboard asks for when nothing is filtered.
 */
export function emptyPayload(): SearchPayload {
  return buildRpcPayload(resolveSearchRpcFilters(createEmptyFiltersOverride(), {})) as SearchPayload;
}
