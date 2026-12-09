/* eslint-disable react-refresh/only-export-components -- context exports provider + hook */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { isCaptureShortcut } from '../../lib/keyboard';
import QuickCaptureDialog from './QuickCaptureDialog';

export interface CaptureApi {
  openCapture: () => void;
  /** The quick capture dialog is open. */
  isOpen: boolean;
}

// Outside a provider (a component rendered on its own in a test) the trigger does nothing.
const CaptureContext = createContext<CaptureApi>({ openCapture: () => {}, isOpen: false });

export const useCapture = () => useContext(CaptureContext);

/**
 * Quick capture as a dialog over the current page (on /quick, the page's own form). Ctrl/⌘+Shift+Q
 * opens it on every route, even while typing. While it (or any other modal) is open, keys inside never reach document, so the
 * shortcut can't open a second one.
 */
export function CaptureProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const onCapturePage = pathname === '/quick';
  // On /quick the page is already the capture form: a dialog over it would share its draft and
  // could save the same text twice. Focus the page's Title instead.
  const openCapture = useCallback(() => {
    if (onCapturePage) document.querySelector<HTMLInputElement>('.app-capture-form--page input')?.focus();
    else setOpen(true);
  }, [onCapturePage]);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isCaptureShortcut(e)) return;
      e.preventDefault();
      openCapture();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [openCapture]);

  const api = useMemo(() => ({ openCapture, isOpen: open }), [openCapture, open]);
  return (
    <CaptureContext.Provider value={api}>
      {children}
      {/* Mounted only while open, so every opening starts from the saved draft and closing restores focus. */}
      {open && <QuickCaptureDialog onClose={close} />}
    </CaptureContext.Provider>
  );
}
