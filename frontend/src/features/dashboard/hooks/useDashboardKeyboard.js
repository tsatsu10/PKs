import { useState, useEffect } from 'react';
import { isTypingTarget } from '../../../lib/keyboard';

function isModalOpen() {
  return document.querySelector('[role="dialog"][aria-modal="true"]') != null;
}

/**
 * Dashboard keyboard shortcuts and scroll progress. Ctrl+K belongs to the shell's palette.
 */
export function useDashboardKeyboard({
  navigate,
  location,
  showQuickAdd,
  setShowQuickAdd,
  closeQuickAdd,
  selectedIdsSize,
  clearSelection,
  searchInputRef,
  quickAddInputRef,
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
  resumeObject,
  pendingObject,
  sparkObject,
  runPromptSuffix,
}) {
  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    function onScroll() {
      const winScroll = document.documentElement.scrollTop || document.body.scrollTop;
      const height = document.documentElement.scrollHeight - document.documentElement.clientHeight;
      setScrollProgress(height > 0 ? (winScroll / height) * 100 : 0);
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    function onKeyDown(e) {
      const listEl = listScrollRef.current;
      if (!listEl || !objects.length) return;
      if (!listEl.contains(document.activeElement)) return;
      if (isTypingTarget(document.activeElement) || isModalOpen()) return;
      // Ctrl/⌘+K is the palette, not "up": a modified key is never a list move.
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key;
      const isDown = key === 'j' || key === 'J' || key === 'ArrowDown';
      const isUp = key === 'k' || key === 'K' || key === 'ArrowUp';
      if (!isDown && !isUp) return;
      e.preventDefault();
      const row = document.activeElement?.closest?.('[data-object-index]');
      const current = row ? parseInt(row.getAttribute('data-object-index') ?? '-1', 10) : -1;
      const nextIndex = isDown ? Math.min(current + 1, objects.length - 1) : Math.max(0, current - 1);
      if (nextIndex === current && current >= 0) return;
      let scrollRow;
      if (viewMode === 'card') {
        scrollRow = Math.floor(nextIndex / Math.max(cardColumns, 1));
      } else if (viewMode === 'stream') {
        scrollRow = streamItems.findIndex((it) => it.kind === 'row' && it.navIndex === nextIndex);
        if (scrollRow < 0) return;
      } else {
        scrollRow = nextIndex;
      }
      listVirtualizer.scrollToIndex(scrollRow, { align: 'auto', behavior: 'auto' });
      setTimeout(() => {
        const rowEl = listEl.querySelector(`[data-object-index="${nextIndex}"]`);
        const link = rowEl?.querySelector?.('.object-card-link, .timeline-row, .table-view-row');
        const toFocus = link instanceof HTMLElement ? link : rowEl;
        if (toFocus instanceof HTMLElement) toFocus.focus();
      }, 50);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [objects.length, listVirtualizer, viewMode, cardColumns, streamItems, listScrollRef]);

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

      if (e.altKey) {
        const trail = [resumeObject, pendingObject, sparkObject];
        const idx = e.code === 'Digit1' ? 0 : e.code === 'Digit2' ? 1 : e.code === 'Digit3' ? 2 : -1;
        if (idx >= 0 && trail[idx]) {
          e.preventDefault();
          navigate(`/objects/${trail[idx].id}${runPromptSuffix}`);
        }
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [
    page,
    totalPages,
    handlePageChange,
    resumeObject,
    pendingObject,
    sparkObject,
    navigate,
    runPromptSuffix,
    setViewMode,
  ]);

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape') {
        if (showQuickAdd) {
          e.preventDefault();
          closeQuickAdd();
          return;
        }
        // With a bulk/export dialog open, Escape must not empty the selection it acts on.
        if (selectedIdsSize > 0 && !isTypingTarget(document.activeElement) && !isModalOpen()) {
          e.preventDefault();
          clearSelection();
          return;
        }
      }
      if (e.key === '/' && !isTypingTarget(document.activeElement) && !isModalOpen()) {
        e.preventDefault();
        if (location.pathname === '/') {
          setShowQuickAdd(true);
          setTimeout(() => quickAddInputRef.current?.focus(), 0);
        } else {
          searchInputRef.current?.focus();
        }
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [location.pathname, showQuickAdd, setShowQuickAdd, closeQuickAdd, selectedIdsSize, clearSelection, quickAddInputRef, searchInputRef]);

  return { scrollProgress };
}
