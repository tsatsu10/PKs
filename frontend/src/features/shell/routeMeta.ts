import { matchPath, useLocation, type Params } from 'react-router-dom';
import type { NavIconKey } from '../../constants/icons';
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
  /** The mobile back pill ("‹ Home"): the page's parent in the mobile stack. None on tab roots. */
  mobileBack?: Required<Crumb>;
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

/** Each settings section's icon (the settings sub-nav and the You hub). */
export const SETTINGS_SECTION_ICONS: Record<string, NavIconKey> = {
  profile: 'profile',
  appearance: 'appearance',
  'domains-tags': 'domainsTags',
  ai: 'ai',
  integrations: 'integrations',
  activity: 'activity',
  data: 'data',
};

const SETTINGS: Crumb = { label: 'Settings', to: '/settings' };
/** All objects: the object page's parent (its crumb, and its back pill on phones). */
export const OBJECTS: Required<Crumb> = { label: 'All objects', to: '/objects' };
const HOME: Required<Crumb> = { label: 'Home', to: '/' };
/** On mobile the library and settings are pushed from the You hub (the sidebar's stand-in). */
const YOU: Required<Crumb> = { label: 'You', to: '/you' };
const library = (label: string) => () => [{ label: 'Library' }, { label }];
const page = (label: string) => () => [{ label }];

/**
 * Per-route chrome: the top bar's crumbs, whether the mobile tab bar shows, and the mobile back
 * pill. The app uses <BrowserRouter> (no route handles), so this table is matched against the pathname. Patterns
 * match the whole path; where two could match (`/objects/new`, `/objects/:id`) the more specific
 * one comes first, and the first match wins.
 */
export const ROUTE_META: RouteMeta[] = [
  { pattern: '/', crumb: page('Home'), mobileChrome: 'tabs' },
  { pattern: '/objects', crumb: page('All objects'), mobileChrome: 'tabs' },
  { pattern: '/objects/new', crumb: () => [OBJECTS, { label: 'New object' }], mobileChrome: 'none', mobileBack: OBJECTS },
  // No back pill from the shell: the object page's own top bar holds it.
  { pattern: '/objects/:id', crumb: () => [OBJECTS, { label: 'Object' }], mobileChrome: 'none' },
  { pattern: '/today', crumb: page('Today'), mobileChrome: 'tabs', crumbAppends: true },
  { pattern: '/search', crumb: page('Search'), mobileChrome: 'none', mobileBack: HOME },
  { pattern: '/quick', crumb: page('Quick capture'), mobileChrome: 'none', mobileBack: HOME },
  { pattern: '/notifications', crumb: page('Notifications'), mobileChrome: 'tabs' },
  { pattern: '/snippets', crumb: library('Snippets'), mobileChrome: 'tabs', mobileBack: YOU },
  { pattern: '/prompts', crumb: library('Prompts'), mobileChrome: 'tabs', mobileBack: YOU },
  { pattern: '/templates', crumb: library('Templates'), mobileChrome: 'none', mobileBack: YOU },
  { pattern: '/trash', crumb: library('Trash'), mobileChrome: 'none', mobileBack: YOU },
  { pattern: '/you', crumb: page('You'), mobileChrome: 'none', mobileBack: HOME },
  { pattern: '/settings', crumb: () => [{ label: 'Settings' }], mobileChrome: 'none', mobileBack: YOU },
  // Sections have no back pill: SettingsLayout shows its own "Settings" link back to the section list.
  { pattern: '/settings/data/import', crumb: () => [SETTINGS, { label: 'Data & import', to: '/settings/data' }, { label: 'Import' }], mobileChrome: 'none' },
  {
    pattern: '/settings/:section',
    crumb: ({ section }) => (section && SETTINGS_SECTIONS[section] ? [SETTINGS, { label: SETTINGS_SECTIONS[section] }] : [{ label: 'Settings' }]),
    mobileChrome: 'none',
  },
];

export interface ResolvedRouteMeta {
  crumbs: Crumb[];
  mobileChrome: MobileChrome;
  mobileBack?: Required<Crumb>;
}

/** Crumbs and mobile chrome for a pathname, with a page's own label (from `useSetCrumb`) applied. */
export function resolveRouteMeta(pathname: string, override: string | null = null): ResolvedRouteMeta {
  for (const meta of ROUTE_META) {
    const match = matchPath({ path: meta.pattern, end: true }, pathname);
    if (!match) continue;
    const crumbs = meta.crumb(match.params);
    if (override) {
      if (meta.crumbAppends) crumbs.push({ label: override });
      else crumbs[crumbs.length - 1] = { label: override };
    }
    return { crumbs, mobileChrome: meta.mobileChrome, mobileBack: meta.mobileBack };
  }
  return { crumbs: [], mobileChrome: 'none' };
}

export function useRouteMeta() {
  const { pathname } = useLocation();
  return resolveRouteMeta(pathname, useCrumbOverride());
}
