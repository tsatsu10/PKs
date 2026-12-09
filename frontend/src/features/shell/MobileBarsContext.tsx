/* eslint-disable react-refresh/only-export-components -- context exports provider + hooks */
import { createContext, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';

type BarsState = { captureReplaced: boolean; setCaptureReplaced: (replaced: boolean) => void };

// Without a provider (a page rendered alone in a test), replacing the capture bar does nothing.
const MobileBarsContext = createContext<BarsState>({ captureReplaced: false, setCaptureReplaced: () => {} });

/** Lets a page put its own bar where the mobile capture bar sits. */
export function MobileBarsProvider({ children }: { children: ReactNode }) {
  const [captureReplaced, setCaptureReplaced] = useState(false);
  const value = useMemo(() => ({ captureReplaced, setCaptureReplaced }), [captureReplaced]);
  return <MobileBarsContext.Provider value={value}>{children}</MobileBarsContext.Provider>;
}

/**
 * While `on`, the page's own bar stands in for the capture bar (M48: the bulk action bar during
 * selection). The tab bar stays.
 */
export function useReplaceCaptureBar(on: boolean) {
  const { setCaptureReplaced } = useContext(MobileBarsContext);
  useLayoutEffect(() => {
    if (!on) return undefined;
    setCaptureReplaced(true);
    return () => setCaptureReplaced(false);
  }, [on, setCaptureReplaced]);
}

/** A page has replaced the capture bar. */
export function useCaptureReplaced(): boolean {
  return useContext(MobileBarsContext).captureReplaced;
}
