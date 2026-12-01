import { describe, it, expect } from 'vitest';
import { LEGACY_REDIRECTS, NAV_GROUPS, NAV_ITEMS } from '../constants/navigation';
import { NAV_ICONS } from '../constants/icons';

// The sidebar and palette list before the redesign (constants/navigation.js).
const OLD_NAV = ['/', '/search', '/quick', '/objects/new', '/paste', '/journal', '/prompts', '/templates', '/notifications', '/audit-logs', '/integrations', '/import', '/trash', '/settings'];

describe('navigation config', () => {
  it('keeps every old nav destination, directly or through a redirect', () => {
    const paths = new Set(NAV_ITEMS.map((i) => i.to));
    for (const to of OLD_NAV) {
      const target = LEGACY_REDIRECTS[to] ?? to;
      expect(paths, `${to} → ${target}`).toContain(target);
    }
  });

  it('has unique ids and paths', () => {
    expect(new Set(NAV_ITEMS.map((i) => i.id)).size).toBe(NAV_ITEMS.length);
    expect(new Set(NAV_ITEMS.map((i) => i.to)).size).toBe(NAV_ITEMS.length);
  });

  it('gives every item a label, a known icon and search keywords', () => {
    for (const item of NAV_ITEMS) {
      expect(item.label).toBeTruthy();
      expect(NAV_ICONS[item.icon]).toBeTruthy();
      expect(item.keywords.length).toBeGreaterThan(0);
    }
  });

  it('does not include About', () => {
    expect(NAV_ITEMS.map((i) => i.to)).not.toContain('/about');
  });

  it('groups the sidebar into primary and library; "more" items are palette only', () => {
    expect(NAV_GROUPS.map((g) => g.id)).toEqual(['primary', 'library']);
    expect(NAV_GROUPS[0].items.map((i) => i.id)).toEqual(['home', 'search', 'objects', 'today']);
    expect(NAV_GROUPS[1].items.map((i) => i.id)).toEqual(['domainsTags', 'prompts', 'snippets', 'templates', 'trash', 'settings']);
    const inSidebar = NAV_GROUPS.flatMap((g) => g.items);
    expect(inSidebar.some((i) => i.group === 'more' || i.sidebar === false)).toBe(false);
    expect(NAV_ITEMS.filter((i) => i.group === 'more').map((i) => i.id)).toEqual(['notifications', 'newObject', 'capture', 'integrations', 'activity', 'import']);
  });

  it('marks the four mobile tabs in order', () => {
    const tabs = NAV_ITEMS.filter((i) => i.mobileTab).sort((a, b) => (a.mobileTab ?? 0) - (b.mobileTab ?? 0));
    expect(tabs.map((i) => i.tabLabel ?? i.label)).toEqual(['Home', 'Objects', 'Today', 'Alerts']);
  });

  it('redirects old URLs to new ones', () => {
    expect(LEGACY_REDIRECTS).toEqual({
      '/journal': '/today',
      '/paste': '/snippets',
      '/integrations': '/settings/integrations',
      '/audit-logs': '/settings/activity',
      '/import': '/settings/data/import',
    });
  });
});
