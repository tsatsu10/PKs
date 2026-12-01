import { createEmptyFiltersOverride } from '../../../hooks/useDashboardSearch';

/**
 * All objects' filters and the URL. The URL carries what a link can name: q, type, status, domain,
 * tag, due=soon, updated=7d, and view=<saved view id>. Custom date ranges stay in page state.
 */

const day = (d) => d.toISOString().slice(0, 10);

/** Today through 7 days ahead (the "Due soon" chip). */
export function dueSoonRange(now = new Date()) {
  const in7 = new Date(now);
  in7.setDate(in7.getDate() + 7);
  return { dueFrom: day(now), dueTo: day(in7) };
}

/** The last 7 days (the "Updated 7 days" chip). */
export function updated7dRange(now = new Date()) {
  const weekAgo = new Date(now);
  weekAgo.setDate(weekAgo.getDate() - 7);
  return { dateFrom: day(weekAgo), dateTo: day(now) };
}

export function isDueSoon(f) {
  const r = dueSoonRange();
  return f.dueFrom === r.dueFrom && f.dueTo === r.dueTo;
}

export function isUpdated7d(f) {
  const r = updated7dRange();
  return f.dateFrom === r.dateFrom && f.dateTo === r.dateTo;
}

/** Every filter field, from the URL: a saved view first, then any explicit params on top. */
export function filtersFromParams(params, views = []) {
  const view = params.get('view') ? views.find((v) => v.id === params.get('view')) : null;
  const f = { ...createEmptyFiltersOverride(), ...(view?.filters ?? {}) };
  if (params.has('q')) f.searchQuery = params.get('q') ?? '';
  if (params.get('type')) f.typeFilter = params.get('type');
  if (params.get('status')) f.statusFilter = params.get('status');
  if (params.get('domain')) f.domainFilter = params.get('domain');
  if (params.get('tag')) f.tagFilter = params.get('tag');
  if (params.get('due') === 'soon') Object.assign(f, dueSoonRange());
  if (params.get('updated') === '7d') Object.assign(f, updated7dRange());
  return f;
}

/** The URL for a set of filters (a saved view's id is dropped: the filters no longer match it). */
export function paramsFromFilters(f) {
  const p = new URLSearchParams();
  const q = (f.searchQuery ?? '').trim();
  if (q) p.set('q', q);
  if (f.typeFilter) p.set('type', f.typeFilter);
  if (f.statusFilter) p.set('status', f.statusFilter);
  if (f.domainFilter) p.set('domain', f.domainFilter);
  if (f.tagFilter) p.set('tag', f.tagFilter);
  if (isDueSoon(f)) p.set('due', 'soon');
  if (isUpdated7d(f)) p.set('updated', '7d');
  return p;
}

/** ?layout= names the layouts as the switcher does; the page keeps its older internal names. */
export const LAYOUT_PARAM = { list: 'stream', gallery: 'card', table: 'table' };
