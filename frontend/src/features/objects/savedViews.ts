import { useCallback, useSyncExternalStore } from 'react';
import { SAVED_FILTERS_KEY } from '../../constants';

/** The filter fields a saved view keeps, as All objects' search state names them. */
export interface SavedFilters {
  searchQuery?: string;
  typeFilter?: string;
  statusFilter?: string;
  domainFilter?: string;
  tagFilter?: string;
  dateFrom?: string;
  dateTo?: string;
  dueFrom?: string;
  dueTo?: string;
}

export interface SavedView {
  id: string;
  name: string;
  filters: SavedFilters;
}

const EMPTY: SavedView[] = [];
const listeners = new Set<() => void>();
let cache: { raw: string | null; views: SavedView[] } = { raw: null, views: EMPTY };

function readRaw(): string | null {
  try {
    return localStorage.getItem(SAVED_FILTERS_KEY);
  } catch {
    return null;
  }
}

function parse(raw: string | null): SavedView[] {
  if (!raw) return EMPTY;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return EMPTY;
    return parsed.filter((v): v is SavedView => !!v && typeof v.id === 'string' && typeof v.name === 'string')
      .map((v) => ({ ...v, filters: v.filters ?? {} }));
  } catch {
    return EMPTY;
  }
}

/** Parsed once per stored string, so every reader gets the same array until it changes. */
function getSnapshot(): SavedView[] {
  const raw = readRaw();
  if (raw !== cache.raw) cache = { raw, views: parse(raw) };
  return cache.views;
}

function write(views: SavedView[]) {
  try {
    localStorage.setItem(SAVED_FILTERS_KEY, JSON.stringify(views));
  } catch { /* storage full or blocked: the views live until reload */ }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab saved or deleted a view.
  const onStorage = (e: StorageEvent) => { if (e.key === SAVED_FILTERS_KEY || e.key === null) listener(); };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

/**
 * The user's saved views on All objects, in the existing `pks-saved-filters` shape. Every caller
 * (the page's View menu, the sidebar's pinned views) shares one store, so a save shows everywhere.
 */
export function useSavedViews(): {
  views: SavedView[];
  save: (name: string, filters: SavedFilters) => SavedView;
  remove: (id: string) => void;
} {
  const views = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const save = useCallback((name: string, filters: SavedFilters) => {
    const view = { id: `saved-${Date.now()}`, name, filters };
    write([...getSnapshot(), view]);
    return view;
  }, []);
  const remove = useCallback((id: string) => {
    write(getSnapshot().filter((v) => v.id !== id));
  }, []);
  return { views, save, remove };
}
