import { SkeletonList } from '../../components/Skeleton';
import QueryError from '../../components/QueryError';
import DashboardPagination from '../../components/DashboardPagination';
import Page from '../../components/ui/Page';
import Button from '../../components/ui/Button';
import SegmentedControl from '../../components/ui/SegmentedControl';
import { useIsMobile } from '../../breakpoints';
import { useReplaceCaptureBar } from '../shell/MobileBarsContext';
import { useDashboardPage } from './hooks/useDashboardPage';
import { useLongPressSelect } from './hooks/useLongPressSelect';
import { LinkedObjectsProvider } from './context/LinkedObjectsContext';
import CommandBar from './components/Toolbar/CommandBar';
import BulkActionRibbon from './components/Selection/BulkActionRibbon';
import ObjectsFilterRow from './components/ObjectsFilterRow';
import ObjectsViewMenu from './components/ObjectsViewMenu';
import ObjectsTable from './components/ObjectsTable';
import DashboardObjectList from './components/DashboardObjectList';
import DashboardModals from './components/DashboardModals';
import { DashboardEmptyFirstRun, DashboardEmptyNoResults } from './components/Empty/DashboardEmptyStates';
import './AllObjectsPage.css';

const LAYOUTS = [
  { value: 'stream', label: 'List' },
  { value: 'card', label: 'Gallery' },
  { value: 'table', label: 'Table' },
];

const plural = (n) => `${n} object${n === 1 ? '' : 's'}`;

function countLabel({ objects, totalCount, page, totalPages }) {
  if (objects.length === 0) return 'No results';
  const pages = totalPages > 1 ? ` · page ${page} of ${totalPages}` : '';
  return `${totalCount != null ? plural(totalCount) : plural(objects.length)}${pages}`;
}

/**
 * All objects (boards 21 and 42, M26/M29/M48): every object as a List, Gallery or Table, with the
 * filter row, search, export, the View menu (density, saved views) and the bulk action bar.
 */
export default function AllObjectsPage() {
  const page = useDashboardPage();
  const {
    user, loading, error, listError, retryList, objects, searchQuery, setSearchQuery, handleSearchSubmit,
    searchInputRef, totalCount, totalPages, pageSize, hasActiveFilters, clearFilters, handlePageChange,
    viewMode, setViewMode, listDensity, setListDensity, savedViews, saveCurrentView, deleteSavedView,
    selectedIds, selectionMode, toggleSelect, selectAllOnPage, clearSelection, listScrollRef, listVirtualizer,
    listScrollMargin, cardColumns, streamItems,
    setShowExportModal, setExportScope, setBulkModal, setBulkTagId, setBulkDomainId, setBulkStatus, setBulkType,
    domains, tags,
  } = page;
  const openExport = (scope) => { setExportScope(scope); setShowExportModal(true); };
  const longPress = useLongPressSelect({ objects, selectedIds, toggleSelect });
  // M48 on a phone: "N selected · Cancel" in place of the title row, the bulk bar in the capture bar's.
  const selecting = selectedIds.size > 0;
  const mobileSelecting = useIsMobile() && selecting;
  useReplaceCaptureBar(selecting);
  // Cancel goes away with the selection: focus moves to the page heading (it stays mounted) first.
  const cancelSelection = (e) => {
    e.currentTarget.closest('.ui-page')?.querySelector('h1')?.focus();
    clearSelection();
  };
  const pagination = (
    <DashboardPagination
      page={page.page}
      totalPages={totalPages}
      totalCount={totalCount}
      pageSize={pageSize}
      itemCount={objects.length}
      loading={loading}
      onPageChange={handlePageChange}
    />
  );

  let list;
  if (loading) list = <SkeletonList lines={8} />;
  else if (objects.length === 0) list = hasActiveFilters ? <DashboardEmptyNoResults onClearAll={clearFilters} /> : <DashboardEmptyFirstRun />;
  else {
    list = (
      <>
        {(totalPages > 1 || page.page > 1) && pagination}
        {viewMode === 'table' ? (
          <ObjectsTable
            listScrollRef={listScrollRef}
            objects={objects}
            listDensity={listDensity}
            selectedIds={selectedIds}
            toggleSelect={toggleSelect}
            onSelectAllPage={selectAllOnPage}
            onClearSelection={clearSelection}
          />
        ) : (
          <DashboardObjectList
            listScrollRef={listScrollRef}
            listVirtualizer={listVirtualizer}
            scrollMargin={listScrollMargin}
            objects={objects}
            viewMode={viewMode}
            listDensity={listDensity}
            cardColumns={cardColumns}
            streamItems={streamItems}
            selectedIds={selectedIds}
            toggleSelect={toggleSelect}
            selectionMode={selectionMode}
            totalCount={totalCount}
            positionOffset={(page.page - 1) * pageSize}
          />
        )}
        {pagination}
      </>
    );
  }

  return (
    <Page
      title="All objects"
      titleHidden={mobileSelecting}
      width="wide"
      className="all-objects"
      actions={mobileSelecting ? (
        <>
          <p className="all-objects-selected">{selectedIds.size} selected</p>
          <Button variant="ghost" onClick={cancelSelection}>Cancel</Button>
        </>
      ) : (
        <>
          <CommandBar
            searchInputRef={searchInputRef}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onSearchSubmit={handleSearchSubmit}
          />
          <Button size="sm" onClick={() => openExport(selectedIds.size > 0 ? 'selected' : 'filtered')}>Export</Button>
          <ObjectsViewMenu
            listDensity={listDensity}
            setListDensity={setListDensity}
            savedViews={savedViews}
            saveCurrentView={saveCurrentView}
            deleteSavedView={deleteSavedView}
          />
        </>
      )}
    >
      <div className={`all-objects-main${selecting ? ' all-objects-main--bulk' : ''}`} aria-busy={loading} {...longPress}>
        <div className="ui-visually-hidden" aria-live="polite" aria-atomic="true">
          {selectedIds.size > 0 ? `${plural(selectedIds.size)} selected` : ''}
        </div>
        <a href="#dashboard-object-list" className="skip-link">Skip to object list</a>

        <div className="all-objects-subhead">
          <p className="all-objects-count" aria-live="polite">{loading ? '' : countLabel({ objects, totalCount, page: page.page, totalPages })}</p>
          <SegmentedControl label="Layout" size="sm" value={viewMode} onChange={setViewMode} options={LAYOUTS} />
        </div>

        <ObjectsFilterRow page={page} />

        {listError ? (
          <QueryError what="your objects" error={listError} onRetry={retryList} />
        ) : error && (
          <div className="all-objects-error" role="alert">{error}</div>
        )}

        <LinkedObjectsProvider userId={user?.id ?? null}>{list}</LinkedObjectsProvider>

        <DashboardModals {...page} />
        <BulkActionRibbon
          count={selectedIds.size}
          onClear={clearSelection}
          onSelectAllPage={selectAllOnPage}
          onAddTag={() => { setBulkModal('add_tag'); setBulkTagId(tags[0]?.id ?? ''); }}
          onAddDomain={() => { setBulkModal('add_domain'); setBulkDomainId(domains[0]?.id ?? ''); }}
          onSetStatus={() => { setBulkModal('set_status'); setBulkStatus('active'); }}
          onChangeType={() => { setBulkModal('change_type'); setBulkType('note'); }}
          onExport={() => openExport('selected')}
          onDelete={() => setBulkModal('delete')}
        />
      </div>
    </Page>
  );
}
