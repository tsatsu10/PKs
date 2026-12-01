import { useState } from 'react';
import { useIsMobile } from '../../../breakpoints';
import DashboardFilterPanel from '../../../components/DashboardFilterPanel';
import Chip from '../../../components/ui/Chip';
import FilterBar from '../../../components/ui/FilterBar';
import Popover from '../../../components/ui/Popover';
import Sheet from '../../../components/ui/Sheet';
import { dueSoonRange, isDueSoon, isUpdated7d, updated7dRange } from '../lib/filterParams';

/** The "+ Filter" trigger, drawn as an outline chip; it takes the Popover's trigger props. */
function AddFilterChip(props) {
  return (
    <span className="ui-chip ui-chip--outline">
      <button type="button" className="ui-chip-label ui-chip-button" {...props}>+ Filter</button>
    </span>
  );
}

/**
 * The All objects filter row (boards 21/42): the active filters as removable chips, "+ Filter"
 * (the filter panel in a Popover, or a Sheet on a phone, applied with its Apply button), and the
 * quick chips "Due soon", "Updated 7 days" and the first eight domains, which apply at once.
 */
export default function ObjectsFilterRow({ page }) {
  const {
    filterChips, applyFilters, applyFilterPanel, discardFilterEdits, clearFilters, appliedFilters, domains, tags,
    createDomainInline, createTagInline, typeFilter, setTypeFilter, statusFilter, setStatusFilter, domainFilter, setDomainFilter, tagFilter, setTagFilter,
    dateFrom, setDateFrom, dateTo, setDateTo, dueFrom, setDueFrom, dueTo, setDueTo,
  } = page;
  const mobile = useIsMobile();
  const [sheetOpen, setSheetOpen] = useState(false);
  // The quick chips show the applied filters, not an edit still open in the panel.
  const dueSoon = isDueSoon(appliedFilters);
  const updated7d = isUpdated7d(appliedFilters);
  const appliedDomain = appliedFilters.domainFilter;

  const panel = (close) => (
    <DashboardFilterPanel
      typeFilter={typeFilter} setTypeFilter={setTypeFilter}
      statusFilter={statusFilter} setStatusFilter={setStatusFilter}
      domainFilter={domainFilter} setDomainFilter={setDomainFilter}
      tagFilter={tagFilter} setTagFilter={setTagFilter}
      dateFrom={dateFrom} setDateFrom={setDateFrom}
      dateTo={dateTo} setDateTo={setDateTo}
      dueFrom={dueFrom} setDueFrom={setDueFrom}
      dueTo={dueTo} setDueTo={setDueTo}
      domains={domains} tags={tags}
      onCreateDomain={createDomainInline} onCreateTag={createTagInline}
      onApply={() => { applyFilterPanel(); close(); }}
      onClear={() => { clearFilters(); close(); }}
    />
  );

  return (
    <div className="objects-filter-row">
      <FilterBar label="Filters" chips={filterChips} onClearAll={clearFilters}>
        {mobile ? (
          <>
            <AddFilterChip aria-haspopup="dialog" aria-expanded={sheetOpen} onClick={() => setSheetOpen(true)} />
            <Sheet open={sheetOpen} onClose={() => { setSheetOpen(false); discardFilterEdits(); }} title="Filters" detent="large">
              {panel(() => { setSheetOpen(false); discardFilterEdits(); })}
            </Sheet>
          </>
        ) : (
          <Popover label="Filters" className="objects-filter-popover" onClose={discardFilterEdits} trigger={(p) => <AddFilterChip {...p} />}>
            {(close) => panel(close)}
          </Popover>
        )}
        <Chip
          tone={dueSoon ? 'selected' : 'neutral'}
          pressed={dueSoon}
          onClick={() => applyFilters(dueSoon ? { dueFrom: '', dueTo: '' } : { ...dueSoonRange(), dateFrom: '', dateTo: '' })}
        >
          Due soon
        </Chip>
        <Chip
          tone={updated7d ? 'selected' : 'neutral'}
          pressed={updated7d}
          onClick={() => applyFilters(updated7d ? { dateFrom: '', dateTo: '' } : { ...updated7dRange(), dueFrom: '', dueTo: '' })}
        >
          Updated 7 days
        </Chip>
        {domains.slice(0, 8).map((d) => (
          <Chip
            key={d.id}
            tone={appliedDomain === d.id ? 'selected' : 'neutral'}
            pressed={appliedDomain === d.id}
            onClick={() => applyFilters({ domainFilter: appliedDomain === d.id ? '' : d.id })}
          >
            {d.name}
          </Chip>
        ))}
      </FilterBar>
    </div>
  );
}
