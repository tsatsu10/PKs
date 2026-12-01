/* eslint-disable react-refresh/only-export-components -- context exports provider + hook */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { isPaletteShortcut } from '../../lib/keyboard';
import CommandPalette from './CommandPalette';

export interface PaletteApi {
  /** Opens the palette, optionally with a query already typed. */
  open: (query?: string) => void;
  close: () => void;
  isOpen: boolean;
}

// Outside a provider (a page rendered on its own in a test) the trigger does nothing.
const PaletteContext = createContext<PaletteApi>({ open: () => {}, close: () => {}, isOpen: false });

export const usePalette = () => useContext(PaletteContext);

/**
 * The one command palette. Ctrl/⌘+K toggles it on every route, even while typing. While it is
 * open, keys inside it never reach document (the modal stops them), so the palette closes itself
 * on Ctrl+K too.
 */
export function PaletteProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ open: boolean; query: string }>({ open: false, query: '' });
  const open = useCallback((query?: string) => setState({ open: true, query: typeof query === 'string' ? query : '' }), []);
  const close = useCallback(() => setState((s) => (s.open ? { ...s, open: false } : s)), []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isPaletteShortcut(e)) return;
      e.preventDefault();
      setState((s) => ({ open: !s.open, query: '' }));
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const api = useMemo(() => ({ open, close, isOpen: state.open }), [open, close, state.open]);
  return (
    <PaletteContext.Provider value={api}>
      {children}
      {/* Mounted only while open, so every opening starts fresh and closing restores focus. */}
      {state.open && <CommandPalette initialQuery={state.query} onClose={close} />}
    </PaletteContext.Provider>
  );
}
