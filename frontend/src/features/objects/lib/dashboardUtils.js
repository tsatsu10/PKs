/**
 * All objects page constants and helpers.
 */
export { SAVED_FILTERS_KEY } from '../../../constants';

export const DENSITY_KEY = 'pks-dashboard-density';
export const SEARCH_DEBOUNCE_MS = 300;

/** Gallery cards: 270 wide with a 16 gap on desktop (board 42), two to a row on a phone (M29). */
const GALLERY_CARD = 270;
const GALLERY_GAP = 16;
const GALLERY_TWO_UP_BELOW = 600;

export function getCardColumns(width) {
  if (width < GALLERY_TWO_UP_BELOW) return 2;
  return Math.max(2, Math.min(4, Math.floor((width + GALLERY_GAP) / (GALLERY_CARD + GALLERY_GAP))));
}

export function resolveOwnedObjectIds(selectedIds, objectList, ownerId) {
  if (!ownerId || selectedIds.size === 0) return [];
  const owned = new Set(objectList.filter((o) => o.user_id === ownerId).map((o) => o.id));
  return Array.from(selectedIds).filter((id) => owned.has(id));
}
