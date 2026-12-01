import { useEffect } from 'react';
import { isTypingTarget } from '../../../lib/keyboard';

function isModalOpen() {
  return document.querySelector('[role="dialog"][aria-modal="true"]') != null;
}

/** The focusable link of each layout's row; the row itself carries data-object-index. */
const ROW_LINK = '.object-card-link, .timeline-row, .objects-table-link';

/**
 * All objects list keys: j/k and the arrows move between rows, x selects the focused row, 1/2/3
 * pick the layout, Ctrl/⌘+[ and ] page, Escape clears the selection. Ctrl+K belongs to the shell's
 * palette. The table layout is not virtualized (a page is 20 rows), so it only scrolls into view.
 */
export function useDashboardKeyboard({
  selectedIdsSize,
  clearSelection,
  toggleSelect,
  listScrollRef,
  objects,
  listVirtualizer,
  viewMode,
  setViewMode,
  cardColumns,
  streamItems,
  page,
  totalPages,
  handlePageChange,
}) {
  useEffect(() => {
    function onKeyDown(e) {
      const listEl = listScrollRef.current;
      if (!listEl || !objects.length) return;
      if (!listEl.contains(document.activeElement)) return;
      if (isTypingTarget(document.activeElement) || isModalOpen()) return;
      // Ctrl/⌘+K is the palette, not "up": a modified key is never a list move.
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key;
      const row = document.activeElement?.closest?.('[data-object-index]');
      const current = row ? parseInt(row.getAttribute('data-object-index') ?? '-1', 10) : -1;
      if ((key === 'x' || key === 'X') && current >= 0 && objects[current]) {
        e.preventDefault();
        toggleSelect?.(objects[current].id);
        return;
      }
      const isDown = key === 'j' || key === 'J' || key === 'ArrowDown';
      const isUp = key === 'k' || key === 'K' || key === 'ArrowUp';
      if (!isDown && !isUp) return;
      e.preventDefault();
      const nextIndex = isDown ? Math.min(current + 1, objects.length - 1) : Math.max(0, current - 1);
      if (nextIndex === current && current >= 0) return;
      const focusRow = () => {
        const rowEl = listEl.querySelector(`[data-object-index="${nextIndex}"]`);
        const link = rowEl?.querySelector?.(ROW_LINK);
        const toFocus = link instanceof HTMLElement ? link : rowEl;
        if (toFocus instanceof HTMLElement) {
          toFocus.focus();
          if (viewMode === 'table') toFocus.scrollIntoView?.({ block: 'nearest' });
        }
      };
      if (viewMode === 'table') {
        focusRow();
        return;
      }
      let scrollRow;
      if (viewMode === 'card') {
        scrollRow = Math.floor(nextIndex / Math.max(cardColumns, 1));
      } else {
        scrollRow = streamItems.findIndex((it) => it.kind === 'row' && it.navIndex === nextIndex);
        if (scrollRow < 0) return;
      }
      listVirtualizer.scrollToIndex(scrollRow, { align: 'auto', behavior: 'auto' });
      setTimeout(focusRow, 50);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [objects, listVirtualizer, viewMode, cardColumns, streamItems, listScrollRef, toggleSelect]);

  useEffect(() => {
    function onKeyDown(e) {
      if (isTypingTarget(document.activeElement) || isModalOpen()) return;

      if ((e.metaKey || e.ctrlKey) && e.key === '[' && totalPages > 1 && page > 1) {
        e.preventDefault();
        handlePageChange(page - 1);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === ']' && totalPages > 1 && page < totalPages) {
        e.preventDefault();
        handlePageChange(page + 1);
        return;
      }

      if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.key === '1') { setViewMode('stream'); e.preventDefault(); return; }
        if (e.key === '2') { setViewMode('card'); e.preventDefault(); return; }
        if (e.key === '3') { setViewMode('table'); e.preventDefault(); return; }
      }

      // With a bulk/export dialog open (checked above) or a popover closing, Escape keeps the selection.
      if (e.key === 'Escape' && selectedIdsSize > 0 && !e.defaultPrevented) {
        e.preventDefault();
        clearSelection();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [page, totalPages, handlePageChange, setViewMode, selectedIdsSize, clearSelection]);
}
