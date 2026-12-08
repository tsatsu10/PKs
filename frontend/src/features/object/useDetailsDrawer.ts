import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMediaQuery } from '@mantine/hooks';

/** Below this width the side panel is a drawer, opened by "Details". */
export const DRAWER_QUERY = '(max-width: 1279px)';

/**
 * The side panel's drawer below 1280 px. `openPanel(id)` puts the tab in `?panel=` and, when the
 * panel is a drawer, opens it. Widening to 1280 px or more closes the drawer, so narrowing again
 * doesn't bring it back unasked.
 */
export function useDetailsDrawer() {
  const drawer = useMediaQuery(DRAWER_QUERY, false, { getInitialValueInEffect: false });
  const [open, setOpen] = useState(false);
  if (!drawer && open) setOpen(false);
  const [, setSearchParams] = useSearchParams();
  const openPanel = useCallback((panel: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('panel', panel);
      return next;
    }, { replace: true });
    if (drawer) setOpen(true);
  }, [drawer, setSearchParams]);
  return { drawer, open: drawer && open, setOpen, openPanel };
}
