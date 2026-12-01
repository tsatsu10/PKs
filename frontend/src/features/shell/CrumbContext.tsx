/* eslint-disable react-refresh/only-export-components -- context exports provider + hooks */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

type CrumbState = { crumb: string | null; setCrumb: (label: string | null) => void };

// Without a provider (a page rendered alone in a test), setting a crumb does nothing.
const CrumbContext = createContext<CrumbState>({ crumb: null, setCrumb: () => {} });

/** Holds the label a page gives its own crumb (an object's title, a journal date). */
export function CrumbProvider({ children }: { children: ReactNode }) {
  const [crumb, setCrumb] = useState<string | null>(null);
  const value = useMemo(() => ({ crumb, setCrumb }), [crumb]);
  return <CrumbContext.Provider value={value}>{children}</CrumbContext.Provider>;
}

/**
 * Gives the current page's crumb a label while the caller is mounted, e.g. an object's title.
 * It replaces the route's last crumb (on Today it is added after "Today"). Empty: no change.
 */
export function useSetCrumb(label: string | null | undefined) {
  const { setCrumb } = useContext(CrumbContext);
  useEffect(() => {
    if (!label) return undefined;
    setCrumb(label);
    return () => setCrumb(null);
  }, [label, setCrumb]);
}

/** The label set by `useSetCrumb`, if any. */
export function useCrumbOverride(): string | null {
  return useContext(CrumbContext).crumb;
}
