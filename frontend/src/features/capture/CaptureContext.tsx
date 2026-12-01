/* eslint-disable react-refresh/only-export-components -- context exports provider + hook */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { isCaptureShortcut } from '../../lib/keyboard';
import QuickCaptureDialog from './QuickCaptureDialog';

export interface CaptureApi {
  openCapture: () => void;
}

// Outside a provider (a component rendered on its own in a test) the trigger does nothing.
const CaptureContext = createContext<CaptureApi>({ openCapture: () => {} });

export const useCapture = () => useContext(CaptureContext);

/**
 * Quick capture as a dialog over the current page. Ctrl/⌘+Shift+Q opens it on every route, even
 * while typing. While it (or any other modal) is open, keys inside never reach document, so the
 * shortcut can't open a second one.
 */
export function CaptureProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const openCapture = useCallback(() => setOpen(true), []);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isCaptureShortcut(e)) return;
      e.preventDefault();
      setOpen(true);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const api = useMemo(() => ({ openCapture }), [openCapture]);
  return (
    <CaptureContext.Provider value={api}>
      {children}
      {/* Mounted only while open, so every opening starts from the saved draft and closing restores focus. */}
      {open && <QuickCaptureDialog onClose={close} />}
    </CaptureContext.Provider>
  );
}
