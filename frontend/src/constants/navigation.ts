/**
 * Single source of truth for app navigation: the sidebar, the command palette and (later) the
 * mobile tabs all read this, so a page can't be reachable from one and missing from the others.
 */
import type { NavIconKey } from './icons';

export interface NavItem {
  id: string;
  to: string;
  label: string;
  icon: NavIconKey;
  /** Extra words the palette matches on. */
  keywords: string[];
  /** 'more' items are in the palette only. */
  group: 'primary' | 'library' | 'more';
  /** Key names, as for Kbd. */
  shortcut?: string[];
  /** Position in the mobile tab bar. */
  mobileTab?: 1 | 2 | 3 | 4;
  tabLabel?: string;
  /** false: not in the sidebar (still in the palette). */
  sidebar?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'home', to: '/', label: 'Home', icon: 'home', group: 'primary', mobileTab: 1, keywords: ['home', 'dashboard', 'start'] },
  { id: 'search', to: '/search', label: 'Search', icon: 'search', group: 'primary', shortcut: ['mod', 'shift', 'S'], keywords: ['search', 'find', 'query'] },
  { id: 'objects', to: '/objects', label: 'All objects', icon: 'objects', group: 'primary', mobileTab: 2, tabLabel: 'Objects', keywords: ['objects', 'all', 'list', 'notes', 'filter'] },
  { id: 'today', to: '/today', label: 'Today', icon: 'today', group: 'primary', mobileTab: 3, keywords: ['today', 'journal', 'calendar', 'diary', 'entry', 'daily'] },

  { id: 'domainsTags', to: '/settings/domains-tags', label: 'Domains & tags', icon: 'domainsTags', group: 'library', keywords: ['domains', 'tags', 'taxonomy'] },
  { id: 'prompts', to: '/prompts', label: 'Prompts', icon: 'prompts', group: 'library', keywords: ['prompts', 'prompt', 'bank'] },
  { id: 'snippets', to: '/snippets', label: 'Snippets', icon: 'snippets', group: 'library', keywords: ['snippets', 'snippet', 'paste', 'pastebin', 'code'] },
  { id: 'templates', to: '/templates', label: 'Templates', icon: 'templates', group: 'library', keywords: ['templates', 'template', 'forms'] },
  { id: 'trash', to: '/trash', label: 'Trash', icon: 'trash', group: 'library', keywords: ['trash', 'deleted', 'restore'] },
  { id: 'settings', to: '/settings', label: 'Settings', icon: 'settings', group: 'library', keywords: ['settings', 'preferences', 'profile', 'account'] },

  { id: 'notifications', to: '/notifications', label: 'Notifications', icon: 'notifications', group: 'more', sidebar: false, mobileTab: 4, tabLabel: 'Alerts', keywords: ['notifications', 'notify', 'alerts'] },
  { id: 'newObject', to: '/objects/new', label: 'New object', icon: 'newObject', group: 'more', sidebar: false, shortcut: ['mod', 'N'], keywords: ['new', 'create', 'object'] },
  { id: 'capture', to: '/quick', label: 'Quick capture', icon: 'capture', group: 'more', sidebar: false, shortcut: ['mod', 'shift', 'Q'], keywords: ['quick', 'capture', 'add'] },
  { id: 'integrations', to: '/settings/integrations', label: 'Integrations', icon: 'integrations', group: 'more', sidebar: false, keywords: ['integrations', 'webhooks'] },
  { id: 'activity', to: '/settings/activity', label: 'Activity log', icon: 'activity', group: 'more', sidebar: false, keywords: ['activity', 'audit', 'logs', 'history'] },
  { id: 'import', to: '/settings/data/import', label: 'Import', icon: 'import', group: 'more', sidebar: false, keywords: ['import', 'upload', 'csv', 'markdown'] },
];

export interface NavGroup {
  id: 'primary' | 'library';
  /** Shown as the group's heading; the primary group has none. */
  label: string | null;
  items: NavItem[];
}

const inSidebar = (group: NavGroup['id']) => NAV_ITEMS.filter((i) => i.group === group && i.sidebar !== false);

/** The sidebar's groups. Pinned views sit between them. */
export const NAV_GROUPS: NavGroup[] = [
  { id: 'primary', label: null, items: inSidebar('primary') },
  { id: 'library', label: 'Library', items: inSidebar('library') },
];

/** Old URLs and where they live now. The router redirects them, keeping the query and hash. */
export const LEGACY_REDIRECTS: Record<string, string> = {
  '/journal': '/today',
  '/paste': '/snippets',
  '/integrations': '/settings/integrations',
  '/audit-logs': '/settings/activity',
  '/import': '/settings/data/import',
};
