import { describe, it, expect } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { resolveRouteMeta, useRouteMeta } from './routeMeta';
import { CrumbProvider, useSetCrumb } from './CrumbContext';

const labels = (path: string) => resolveRouteMeta(path).crumbs.map((c) => c.label);

describe('resolveRouteMeta', () => {
  it('object pages are under All objects', () => {
    const { crumbs } = resolveRouteMeta('/objects/abc');
    expect(crumbs[0]).toEqual({ label: 'All objects', to: '/objects' });
    expect(crumbs).toHaveLength(2);
  });

  it('settings sections are [Settings, <label>]', () => {
    expect(labels('/settings/ai')).toEqual(['Settings', 'AI']);
    expect(labels('/settings/domains-tags')).toEqual(['Settings', 'Domains & tags']);
    expect(labels('/settings/integrations')).toEqual(['Settings', 'Integrations']);
    expect(labels('/settings/activity')).toEqual(['Settings', 'Activity log']);
    expect(labels('/settings/data/import')).toEqual(['Settings', 'Data & import', 'Import']);
    expect(labels('/settings')).toEqual(['Settings']);
  });

  it('library pages are [Library, <label>]', () => {
    expect(labels('/prompts')).toEqual(['Library', 'Prompts']);
    expect(labels('/snippets')).toEqual(['Library', 'Snippets']);
    expect(labels('/templates')).toEqual(['Library', 'Templates']);
    expect(labels('/trash')).toEqual(['Library', 'Trash']);
  });

  it('names the top-level pages', () => {
    expect(labels('/')).toEqual(['Home']);
    expect(labels('/objects')).toEqual(['All objects']);
    expect(labels('/objects/new')).toEqual(['All objects', 'New object']);
    expect(labels('/today')).toEqual(['Today']);
    expect(labels('/search')).toEqual(['Search']);
    expect(labels('/quick')).toEqual(['Quick capture']);
    expect(labels('/notifications')).toEqual(['Notifications']);
  });

  it('shows tabs on tab roots only', () => {
    expect(resolveRouteMeta('/objects/abc').mobileChrome).toBe('none');
    expect(resolveRouteMeta('/').mobileChrome).toBe('tabs');
    for (const p of ['/objects', '/today', '/notifications', '/snippets', '/prompts']) expect(resolveRouteMeta(p).mobileChrome).toBe('tabs');
    for (const p of ['/settings/ai', '/search', '/objects/new', '/trash']) expect(resolveRouteMeta(p).mobileChrome).toBe('none');
  });

  it('/you is a pushed page with no tabs', () => {
    expect(resolveRouteMeta('/you')).toMatchObject({ crumbs: [{ label: 'You' }], mobileChrome: 'none' });
  });

  it('names the mobile back pill: tab roots have none; You hub pages go back to You', () => {
    const back = (p: string) => resolveRouteMeta(p).mobileBack ?? null;
    const HOME = { label: 'Home', to: '/' };
    const YOU = { label: 'You', to: '/you' };
    const OBJECTS = { label: 'All objects', to: '/objects' };
    for (const p of ['/', '/objects', '/today', '/notifications']) expect(back(p)).toBeNull();
    for (const p of ['/you', '/search', '/quick']) expect(back(p)).toEqual(HOME);
    expect(back('/objects/new')).toEqual(OBJECTS);
    // The object page draws its own top bar, with the back pill in it.
    expect(back('/objects/abc')).toBeNull();
    for (const p of ['/snippets', '/prompts', '/templates', '/trash', '/settings']) expect(back(p)).toEqual(YOU);
    // Settings sections keep SettingsLayout's own "Settings" link back to the section list.
    for (const p of ['/settings/ai', '/settings/data/import', '/nope']) expect(back(p)).toBeNull();
  });

  it('has no crumbs for an unknown path', () => {
    expect(resolveRouteMeta('/nope/deeper')).toEqual({ crumbs: [], mobileChrome: 'none' });
  });
});

describe('useRouteMeta', () => {
  const wrapper = (path: string) => function W({ children }: { children: ReactNode }) {
    return createElement(MemoryRouter, { initialEntries: [path] }, createElement(CrumbProvider, null, children));
  };

  it('a page title from useSetCrumb replaces the last crumb', () => {
    const { result } = renderHook(() => { useSetCrumb('My note'); return useRouteMeta(); }, { wrapper: wrapper('/objects/abc') });
    expect(result.current.crumbs).toEqual([{ label: 'All objects', to: '/objects' }, { label: 'My note' }]);
  });

  it('a date on Today is added after Today', () => {
    const { result } = renderHook(() => { useSetCrumb('2026-10-13'); return useRouteMeta(); }, { wrapper: wrapper('/today') });
    expect(result.current.crumbs.map((c) => c.label)).toEqual(['Today', '2026-10-13']);
  });

  it('no label leaves the crumbs alone', () => {
    const { result } = renderHook(() => { useSetCrumb(null); return useRouteMeta(); }, { wrapper: wrapper('/today') });
    expect(result.current.crumbs.map((c) => c.label)).toEqual(['Today']);
  });

  it('the override goes away with the page', () => {
    const { result, rerender } = renderHook(({ on }) => { useSetCrumb(on ? 'Gone soon' : null); return useRouteMeta(); }, {
      wrapper: wrapper('/objects/abc'),
      initialProps: { on: true },
    });
    expect(result.current.crumbs[1].label).toBe('Gone soon');
    rerender({ on: false });
    expect(result.current.crumbs[1].label).not.toBe('Gone soon');
  });
});
