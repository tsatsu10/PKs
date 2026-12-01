import { matchPath, useLocation, type Params } from 'react-router-dom';
import { useCrumbOverride } from './CrumbContext';

export interface Crumb {
  label: string;
  to?: string;
}

export type MobileChrome = 'tabs' | 'none';

export interface RouteMeta {
  pattern: string;
  crumb: (params: Params) => Crumb[];
  mobileChrome: MobileChrome;
  /** A label from `useSetCrumb` is added after the crumbs instead of replacing the last one. */
  crumbAppends?: boolean;
}

/** Settings sections by URL segment (the sections Task 15 routes). */
export const SETTINGS_SECTIONS: Record<string, string> = {
  profile: 'Profile',
  appearance: 'Appearance',
  'domains-tags': 'Domains & tags',
  ai: 'AI',
  integrations: 'Integrations',
  activity: 'Activity log',
  data: 'Data & import',
};

const SETTINGS: Crumb = { label: 'Settings', to: '/settings' };
const OBJECTS: Crumb = { label: 'All objects', to: '/objects' };
const library = (label: string) => () => [{ label: 'Library' }, { label }];
const page = (label: string) => () => [{ label }];

/**
 * Per-route chrome: the top bar's crumbs and whether the mobile tab bar shows. The app uses
 * <BrowserRouter> (no route handles), so this table is matched against the pathname. Patterns
 * match the whole path; where two could match (`/objects/new`, `/objects/:id`) the more specific
 * one comes first, and the first match wins.
 */
export const ROUTE_META: RouteMeta[] = [
  { pattern: '/', crumb: page('Home'), mobileChrome: 'tabs' },
  { pattern: '/objects', crumb: page('All objects'), mobileChrome: 'tabs' },
  { pattern: '/objects/new', crumb: () => [OBJECTS, { label: 'New object' }], mobileChrome: 'none' },
  { pattern: '/objects/:id', crumb: () => [OBJECTS, { label: 'Object' }], mobileChrome: 'none' },
  { pattern: '/today', crumb: page('Today'), mobileChrome: 'tabs', crumbAppends: true },
  { pattern: '/search', crumb: page('Search'), mobileChrome: 'none' },
  { pattern: '/quick', crumb: page('Quick capture'), mobileChrome: 'none' },
  { pattern: '/notifications', crumb: page('Notifications'), mobileChrome: 'tabs' },
  { pattern: '/snippets', crumb: library('Snippets'), mobileChrome: 'tabs' },
  { pattern: '/prompts', crumb: library('Prompts'), mobileChrome: 'tabs' },
  { pattern: '/templates', crumb: library('Templates'), mobileChrome: 'none' },
  { pattern: '/trash', crumb: library('Trash'), mobileChrome: 'none' },
  { pattern: '/settings', crumb: () => [{ label: 'Settings' }], mobileChrome: 'none' },
  { pattern: '/settings/data/import', crumb: () => [SETTINGS, { label: 'Data & import', to: '/settings/data' }, { label: 'Import' }], mobileChrome: 'none' },
  {
    pattern: '/settings/:section',
    crumb: ({ section }) => (section && SETTINGS_SECTIONS[section] ? [SETTINGS, { label: SETTINGS_SECTIONS[section] }] : [{ label: 'Settings' }]),
    mobileChrome: 'none',
  },
];

/** Crumbs and mobile chrome for a pathname, with a page's own label (from `useSetCrumb`) applied. */
export function resolveRouteMeta(pathname: string, override: string | null = null): { crumbs: Crumb[]; mobileChrome: MobileChrome } {
  for (const meta of ROUTE_META) {
    const match = matchPath({ path: meta.pattern, end: true }, pathname);
    if (!match) continue;
    const crumbs = meta.crumb(match.params);
    if (override) {
      if (meta.crumbAppends) crumbs.push({ label: override });
      else crumbs[crumbs.length - 1] = { label: override };
    }
    return { crumbs, mobileChrome: meta.mobileChrome };
  }
  return { crumbs: [], mobileChrome: 'none' };
}

export function useRouteMeta() {
  const { pathname } = useLocation();
  return resolveRouteMeta(pathname, useCrumbOverride());
}
