import { formatObjectTypeLabel } from '../../../constants';
import { isDueSoon, isUpdated7d } from './filterParams';

/**
 * The active filters as removable chips for the filter bar. The "Due soon" and "Updated 7 days"
 * presets are left out: their quick chips show them, pressed, and toggle them off.
 * @param {object} f the filter fields plus `domains`, `tags` and `applyFilters(patch)`
 * @returns {Array<{ id: string, label: string, onRemove: () => void }>}
 */
export function buildFilterChips(f) {
  const { domains, tags, applyFilters } = f;
  const chips = [];
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const add = (id, label, patch) => chips.push({ id, label, onRemove: () => applyFilters(patch) });

  if (f.typeFilter) add('type', `Type: ${cap(formatObjectTypeLabel(f.typeFilter))}`, { typeFilter: '' });
  if (f.statusFilter) add('status', `Status: ${cap(f.statusFilter)}`, { statusFilter: '' });
  if (f.domainFilter) {
    add('domain', `Domain: ${domains.find((x) => x.id === f.domainFilter)?.name ?? '…'}`, { domainFilter: '' });
  }
  if (f.tagFilter) add('tag', `Tag: ${tags.find((x) => x.id === f.tagFilter)?.name ?? '…'}`, { tagFilter: '' });
  if ((f.dateFrom || f.dateTo) && !isUpdated7d(f)) add('updated', 'Updated: custom', { dateFrom: '', dateTo: '' });
  if ((f.dueFrom || f.dueTo) && !isDueSoon(f)) add('due', 'Due: custom', { dueFrom: '', dueTo: '' });
  return chips;
}
