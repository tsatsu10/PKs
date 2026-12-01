import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useSearchParams, useLocation } from 'react-router-dom';
import { useWindowListVirtualizer } from '../../../lib/useWindowListVirtualizer';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../components/ui/Toaster';
import { useDashboardSearch } from '../../../hooks/useDashboardSearch';
import { useIsMobile } from '../../../breakpoints';
import { useDashboardBulkActions } from './useDashboardBulkActions';
import { useDashboardKeyboard } from './useDashboardKeyboard';
import { useSavedViews } from '../savedViews';
import { loadViewMode, saveViewMode } from '../lib/viewMode';
import { buildStreamVirtualItems } from '../lib/streamBuckets';
import { buildFilterChips } from '../lib/filterChips';
import { filtersFromParams, paramsFromFilters, LAYOUT_PARAM } from '../lib/filterParams';
import { DENSITY_KEY, SEARCH_DEBOUNCE_MS, getCardColumns } from '../lib/dashboardUtils';

const searchOf = (params) => {
  const s = params.toString();
  return s ? `?${s}` : '';
};

/**
 * All objects page state, effects and handlers. Filters live in page state and are mirrored to
 * the URL (q, type, status, domain, tag, due, updated); a URL that changes from outside the page
 * (a link, a pinned view, Back) is applied in full.
 */
export function useDashboardPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const search = useDashboardSearch({ userId: user?.id ?? null });
  const {
    objects, loading, setError, searchQuery, setSearchQuery, typeFilter, setTypeFilter, statusFilter,
    setStatusFilter, domainFilter, setDomainFilter, tagFilter, setTagFilter, dateFrom, setDateFrom,
    dateTo, setDateTo, dueFrom, setDueFrom, dueTo, setDueTo, runSearch, domains, tags, page, goToPage,
    appliedRpcPayload, appliedFilters, appliedFiltersRef, retry,
  } = search;
  const [, setSearchParams] = useSearchParams();
  const location = useLocation();
  const { views: savedViews, save: saveView, remove: removeView } = useSavedViews();
  const mobile = useIsMobile();
  const [viewMode, setViewMode] = useState(() => loadViewMode());
  const [listDensity, setListDensity] = useState(() => {
    try { return (localStorage.getItem(DENSITY_KEY) || 'comfortable'); } catch { return 'comfortable'; }
  });
  const searchInputRef = useRef(null);
  const listScrollRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const [cardColumns, setCardColumns] = useState(2);

  const bulk = useDashboardBulkActions({ user, addToast, setError, objects, appliedRpcPayload });

  const streamItems = useMemo(
    () => (viewMode === 'stream' ? buildStreamVirtualItems(objects, listDensity) : []),
    [viewMode, objects, listDensity]
  );

  // Gallery rows: a 314 card (board 42) or a shorter phone card (M29), plus the 16 gap.
  const cardRowHeight = (mobile ? 240 : 314) - (listDensity === 'compact' ? 48 : 0) + 16;
  // The table is a plain <table> of one page (20 rows), so it is not virtualized.
  const virtualizerCount = viewMode === 'card'
    ? Math.max(1, Math.ceil(objects.length / Math.max(cardColumns, 1)))
    : viewMode === 'stream' ? streamItems.length : 0;
  const { virtualizer: listVirtualizer, scrollMargin: listScrollMargin } = useWindowListVirtualizer({
    listRef: listScrollRef,
    count: virtualizerCount,
    estimateSize: (index) => (viewMode === 'card' ? cardRowHeight : streamItems[index]?.size ?? 48),
    overscan: viewMode === 'card' ? 3 : 5,
  });

  useEffect(() => {
    if (viewMode !== 'card') return;
    const el = listScrollRef.current;
    if (!el) return;
    const update = () => setCardColumns(getCardColumns(el.clientWidth));
    update();
    if (typeof ResizeObserver !== 'function') return undefined;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [viewMode, loading, objects.length]);

  // The URL this page last wrote: its own mirror writes are not "navigation" and are not re-applied.
  const ownSearchRef = useRef(null);

  /**
   * Set some filters on top of the applied ones (never the panel's unapplied draft), run the
   * search, and mirror the result to the URL. The panel's Apply passes its draft as the patch.
   */
  const applyFilters = useCallback((patch) => {
    const next = { searchQuery, ...appliedFiltersRef.current, ...patch };
    setSearchQuery(next.searchQuery);
    setTypeFilter(next.typeFilter);
    setStatusFilter(next.statusFilter);
    setDomainFilter(next.domainFilter);
    setTagFilter(next.tagFilter);
    setDateFrom(next.dateFrom);
    setDateTo(next.dateTo);
    setDueFrom(next.dueFrom);
    setDueTo(next.dueTo);
    runSearch(0, next.searchQuery, next);
    const params = paramsFromFilters(next);
    ownSearchRef.current = searchOf(params);
    setSearchParams(params, { replace: true });
  }, [
    searchQuery, appliedFiltersRef, setSearchQuery, setTypeFilter, setStatusFilter, setDomainFilter, setTagFilter, setDateFrom, setDateTo,
    setDueFrom, setDueTo, runSearch, setSearchParams,
  ]);

  // The URL changed from outside (first load, a link, a pinned view, Back): apply it in full.
  const viewsRef = useRef(savedViews);
  useEffect(() => { viewsRef.current = savedViews; }, [savedViews]);
  useEffect(() => {
    if (!user?.id) return;
    if (location.search === ownSearchRef.current) return;
    ownSearchRef.current = null;
    const params = new URLSearchParams(location.search);
    const f = filtersFromParams(params, viewsRef.current);
    setSearchQuery(f.searchQuery);
    setTypeFilter(f.typeFilter);
    setStatusFilter(f.statusFilter);
    setDomainFilter(f.domainFilter);
    setTagFilter(f.tagFilter);
    setDateFrom(f.dateFrom);
    setDateTo(f.dateTo);
    setDueFrom(f.dueFrom);
    setDueTo(f.dueTo);
    runSearch(0, f.searchQuery, f);
    const layout = LAYOUT_PARAM[params.get('layout') ?? ''];
    if (layout) setViewMode(layout);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- URL-driven filter sync only
  }, [user?.id, location.search]);

  /** The panel's Apply: its draft becomes the applied filters. */
  const applyFilterPanel = () => applyFilters({
    typeFilter, statusFilter, domainFilter, tagFilter, dateFrom, dateTo, dueFrom, dueTo,
  });

  /** The panel closed without Apply: its draft goes back to the applied filters. */
  const discardFilterEdits = useCallback(() => {
    const f = appliedFiltersRef.current;
    setTypeFilter(f.typeFilter);
    setStatusFilter(f.statusFilter);
    setDomainFilter(f.domainFilter);
    setTagFilter(f.tagFilter);
    setDateFrom(f.dateFrom);
    setDateTo(f.dateTo);
    setDueFrom(f.dueFrom);
    setDueTo(f.dueTo);
  }, [
    appliedFiltersRef, setTypeFilter, setStatusFilter, setDomainFilter, setTagFilter, setDateFrom, setDateTo,
    setDueFrom, setDueTo,
  ]);

  const filterChips = useMemo(
    () => buildFilterChips({ ...appliedFilters, domains, tags, applyFilters }),
    [appliedFilters, domains, tags, applyFilters]
  );

  const clearBulkSelection = bulk.clearSelection;
  const handlePageChange = useCallback((nextPage) => {
    goToPage(nextPage);
    clearBulkSelection();
    listScrollRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  }, [goToPage, clearBulkSelection]);

  useDashboardKeyboard({
    selectedIdsSize: bulk.selectedIds.size,
    clearSelection: bulk.clearSelection,
    toggleSelect: bulk.toggleSelect,
    listScrollRef,
    objects,
    listVirtualizer,
    viewMode,
    setViewMode,
    cardColumns,
    streamItems,
    page,
    totalPages: search.totalPages,
    handlePageChange,
  });

  useEffect(() => { saveViewMode(viewMode); }, [viewMode]);
  useEffect(() => {
    try { localStorage.setItem(DENSITY_KEY, listDensity); } catch { /* ignore */ }
  }, [listDensity]);

  // Debounced live search (skip first mount to avoid a double run with the URL effect).
  const searchDebounceInitialRef = useRef(true);
  useEffect(() => {
    if (!user?.id) return;
    if (searchDebounceInitialRef.current) {
      searchDebounceInitialRef.current = false;
      return;
    }
    // The typed query with the applied filters: a draft in the filter panel stays out.
    const t = setTimeout(() => runSearch(0, searchQuery, { ...appliedFiltersRef.current, searchQuery }), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [searchQuery, user?.id, runSearch, appliedFiltersRef]);

  function handleSearchSubmit(e) {
    e.preventDefault();
    applyFilters({});
  }

  function saveCurrentView(name) {
    // The applied filters, not an edit still open in the filter panel.
    const view = saveView(name.trim() || 'Saved view', { searchQuery, ...appliedFiltersRef.current });
    addToast('success', `Saved "${view.name}"`);
  }

  function deleteSavedView(id) {
    removeView(id);
    addToast('success', 'Saved view removed');
  }

  return {
    ...search,
    clearFilters: () => applyFilters({
      searchQuery: '', typeFilter: '', statusFilter: '', domainFilter: '', tagFilter: '', dateFrom: '', dateTo: '', dueFrom: '', dueTo: '',
    }),
    retryList: retry,
    user,
    applyFilters,
    applyFilterPanel,
    discardFilterEdits,
    viewMode,
    setViewMode,
    listDensity,
    setListDensity,
    savedViews,
    saveCurrentView,
    deleteSavedView,
    searchInputRef,
    listScrollRef,
    cardColumns,
    streamItems,
    listVirtualizer,
    listScrollMargin,
    filterChips,
    handlePageChange,
    handleSearchSubmit,
    ...bulk,
  };
}
