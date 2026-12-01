import { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search as SearchIcon, SearchX, X } from 'lucide-react';
import { useWindowListVirtualizer } from '../lib/useWindowListVirtualizer';
import { useAuth } from '../context/AuthContext';
import DashboardFilterPanel from '../components/DashboardFilterPanel';
import TypeMark from '../components/TypeMark';
import QueryError from '../components/QueryError';
import { createEmptyFiltersOverride, resolveSearchRpcFilters, buildRpcPayload } from '../hooks/useDashboardSearch';
import { useTaxonomy } from '../data/taxonomy';
import { useSearchResults } from '../data/objects';
import { usePrefetchObject } from '../data/usePrefetchObject';
import { SkeletonList } from '../components/Skeleton';
import { formatObjectTypeLabel } from '../constants';
import { formatRelativeTime } from '../lib/relativeTime';
import { buildFilterChips } from '../features/objects/lib/filterChips';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import EmptyState from '../components/ui/EmptyState';
import FilterBar from '../components/ui/FilterBar';
import Highlight from '../components/ui/Highlight';
import IconButton from '../components/ui/IconButton';
import Input from '../components/ui/Input';
import Page from '../components/ui/Page';
import './Search.css';

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Wraps each query word found in a title in `<b>`, the markup Highlight renders. */
function markWords(text, query) {
  const words = query.split(/\s+/).filter(Boolean).map(escapeRe);
  return words.length ? text.replace(new RegExp(`(${words.join('|')})`, 'gi'), '<b>$1</b>') : text;
}

const typeLabel = (type) => {
  const t = formatObjectTypeLabel(type);
  return t.charAt(0).toUpperCase() + t.slice(1);
};

const NO_FILTERS = { typeFilter: '', statusFilter: '', domainFilter: '', tagFilter: '', dateFrom: '', dateTo: '', dueFrom: '', dueTo: '' };

const TIPS = [
  'Every word you type has to match.',
  'Titles, summaries, content, tags and text inside attached files are searched.',
  'Use Filters to narrow by type, status, domain, tag, updated or due date.',
  'Press Ctrl K anywhere to jump to an object or run a command.',
];

/**
 * Search (board 12, mobile M03): the query, the current filters as chips, and the matches as
 * snippet cards with the matched words marked. The result list is virtualised and scrolls with the page.
 */
export default function Search() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const qFromUrl = searchParams.get('q') ?? '';
  const [query, setQuery] = useState(qFromUrl);
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [domainFilter, setDomainFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [dueFrom, setDueFrom] = useState('');
  const [dueTo, setDueTo] = useState('');
  const { domains, tags } = useTaxonomy(user?.id ?? null);
  const prefetch = usePrefetchObject();
  const [showFilters, setShowFilters] = useState(false);
  const listScrollRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const queryInputRef = useRef(/** @type {HTMLInputElement | null} */ (null));

  // Filters of the search that actually ran; identical payloads share one cache entry (B11).
  const [applied, setApplied] = useState(null);
  // The filters behind `applied`: the chips, the count and the empty states follow these, not the panel's unapplied edits.
  const [appliedFilters, setAppliedFilters] = useState(NO_FILTERS);
  const results = useSearchResults(user?.id ? applied : null);
  const objects = useMemo(() => results.data?.pages.flat() ?? [], [results.data]);
  const loading = results.isPending && applied !== null;
  const loadingMore = results.isFetchingNextPage;
  const hasMore = !!results.hasNextPage;

  // The results scroll with the page, not in their own box (M5).
  const { virtualizer: listVirtualizer, scrollMargin } = useWindowListVirtualizer({
    listRef: listScrollRef,
    count: objects.length,
    estimateSize: () => 112,
    overscan: 5,
  });

  useEffect(() => {
    setQuery(qFromUrl);
  }, [qFromUrl]);

  function runSearch(queryOverride = null, filtersOverride = null) {
    const state = { searchQuery: query, typeFilter, statusFilter, domainFilter, tagFilter, dateFrom, dateTo, dueFrom, dueTo };
    const f = resolveSearchRpcFilters(filtersOverride, state, queryOverride);
    setApplied(buildRpcPayload(f));
    setAppliedFilters({
      typeFilter: f.typeF ?? '', statusFilter: f.statusF ?? '', domainFilter: f.domF ?? '', tagFilter: f.tagF ?? '',
      dateFrom: f.dateFromF ?? '', dateTo: f.dateToF ?? '', dueFrom: f.dueFromF ?? '', dueTo: f.dueToF ?? '',
    });
  }

  useEffect(() => {
    if (!user?.id) return;
    runSearch(qFromUrl || undefined);
    // Only run when user or URL query changes, not when runSearch identity changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, qFromUrl]);

  function handleSubmit(e) {
    e.preventDefault();
    const q = query.trim();
    setSearchParams(q ? { q } : {});
  }

  const filterState = { typeFilter, statusFilter, domainFilter, tagFilter, dateFrom, dateTo, dueFrom, dueTo };
  const setters = {
    typeFilter: setTypeFilter, statusFilter: setStatusFilter, domainFilter: setDomainFilter, tagFilter: setTagFilter,
    dateFrom: setDateFrom, dateTo: setDateTo, dueFrom: setDueFrom, dueTo: setDueTo,
  };
  const hasFilters = Object.values(appliedFilters).some(Boolean);

  /** Changes some filters and searches again at once (a chip's remove button, Clear all). */
  function applyFilters(patch) {
    Object.entries({ ...appliedFilters, ...patch }).forEach(([k, v]) => setters[k](v));
    runSearch(null, { ...createEmptyFiltersOverride(), ...appliedFilters, ...patch, searchQuery: qFromUrl });
  }
  const clearFilters = () => applyFilters(NO_FILTERS);
  const filterChips = buildFilterChips({ ...appliedFilters, domains, tags, applyFilters });

  function loadMore() {
    results.fetchNextPage();
  }

  const q = qFromUrl.trim();
  const searchable = q !== '' || hasFilters;
  const countText = `${objects.length}${hasMore ? '+' : ''} result${objects.length === 1 && !hasMore ? '' : 's'}`;

  return (
    <Page title="Search objects" width="wide" className="search-page">
      <div className="search-layout">
        <div className="search-main">
          <form onSubmit={handleSubmit} className="search-form" role="search">
            <SearchIcon size={20} aria-hidden="true" className="search-form-icon" />
            <Input
              ref={queryInputRef}
              type="text"
              enterKeyHint="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search titles, content, tags and files"
              className="search-input"
              aria-label="Search"
              autoComplete="off"
              // eslint-disable-next-line jsx-a11y/no-autofocus -- the search page exists to type into this field
              autoFocus
            />
            {query && (
              <IconButton
                label="Clear search"
                icon={X}
                className="search-clear"
                onClick={() => { setQuery(''); setSearchParams({}); queryInputRef.current?.focus(); }}
              />
            )}
          </form>

          <FilterBar label="Current filters" chips={filterChips} onClearAll={clearFilters}>
            <span className="ui-chip ui-chip--outline">
              <button
                type="button"
                className="ui-chip-label ui-chip-button"
                aria-expanded={showFilters}
                onClick={() => setShowFilters((v) => !v)}
              >
                Filters
              </button>
            </span>
          </FilterBar>
          {showFilters && (
            <DashboardFilterPanel
              typeFilter={typeFilter}
              setTypeFilter={setTypeFilter}
              statusFilter={statusFilter}
              setStatusFilter={setStatusFilter}
              domainFilter={domainFilter}
              setDomainFilter={setDomainFilter}
              tagFilter={tagFilter}
              setTagFilter={setTagFilter}
              dateFrom={dateFrom}
              setDateFrom={setDateFrom}
              dateTo={dateTo}
              setDateTo={setDateTo}
              dueFrom={dueFrom}
              setDueFrom={setDueFrom}
              dueTo={dueTo}
              setDueTo={setDueTo}
              domains={domains}
              tags={tags}
              onApply={() => runSearch(null, { searchQuery: query, ...filterState })}
              onClear={() => {
                // Clears the query as well, so the field, the URL, the results and the empty state agree.
                setQuery('');
                Object.entries(NO_FILTERS).forEach(([k, v]) => setters[k](v));
                runSearch(null, createEmptyFiltersOverride());
                if (qFromUrl) setSearchParams({});
              }}
            />
          )}

          {results.error && (
            <QueryError what="search results" error={results.error} onRetry={() => results.refetch()} />
          )}

          {searchable && !loading && objects.length > 0 && (
            <p className="search-count" aria-live="polite">{countText}</p>
          )}

          {searchable && loading && (
            <div className="search-loading" role="status" aria-live="polite">
              <SkeletonList lines={8} />
            </div>
          )}
          {searchable && !loading && objects.length > 0 && (
            <div ref={listScrollRef} className="search-results-scroll" role="list" aria-label="Search results">
              <div role="presentation" style={{ height: `${listVirtualizer.getTotalSize()}px`, width: '100%', position: 'relative' }}>
                {listVirtualizer.getVirtualItems().map((virtualRow) => {
                  const o = objects[virtualRow.index];
                  const body = o.snippet || o.summary;
                  const meta = [typeLabel(o.type), o.updated_at && `updated ${formatRelativeTime(o.updated_at)}`].filter(Boolean).join(' · ');
                  return (
                    <div
                      key={o.id}
                      className="search-result"
                      style={{ height: `${virtualRow.size}px`, transform: `translateY(${virtualRow.start - scrollMargin}px)` }}
                      role="listitem"
                      aria-posinset={virtualRow.index + 1}
                      aria-setsize={hasMore ? -1 : objects.length}
                    >
                      <Link to={`/objects/${o.id}`} className="search-result-link" {...prefetch(o.id)}>
                        <TypeMark type={o.type} size={36} />
                        <span className="search-result-text">
                          <span className="search-result-title"><Highlight text={markWords(o.title || 'Untitled', q)} /></span>
                          {body && <span className="search-result-snippet"><Highlight text={body} /></span>}
                          <span className="search-result-meta">{meta}</span>
                        </span>
                      </Link>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          {searchable && !loading && objects.length === 0 && (
            <EmptyState
              icon={SearchX}
              title={q ? `No matches for “${q}”` : 'No matches'}
              description="Try different keywords, or remove a filter."
              action={hasFilters ? <Button onClick={clearFilters}>Clear filters</Button> : undefined}
            />
          )}
          {!searchable && (
            <EmptyState
              icon={SearchIcon}
              title="Search your objects"
              description="Type a word to search titles, summaries, content, tags and files."
            />
          )}
          {searchable && !loading && hasMore && (
            <Button className="search-load-more" onClick={loadMore} disabled={loadingMore}>
              {loadingMore ? 'Loading…' : 'Load more'}
            </Button>
          )}
        </div>

        <aside className="search-rail" aria-label="Search help">
          <Card as="section" title="Tips" titleLevel={2}>
            <ul className="search-tips">
              {TIPS.map((t) => <li key={t}>{t}</li>)}
            </ul>
          </Card>
        </aside>
      </div>
    </Page>
  );
}
