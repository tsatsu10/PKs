/* global process */
import { test, expect, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  createObject, openConnectionsSheet, openDetailsSheet, openFilesSheet, openVersionHistorySheet, settleAnimations,
  startSelection,
} from './support';

/**
 * Phase 0b-1: axe smoke test, report mode.
 *
 * One pass per route and theme. Unset A11Y_STRICT logs an [axe] line per pass and always
 * passes (the 0b-1 baseline). A11Y_STRICT=1 (set in CI from part 4 on) fails the test on
 * any serious or critical violation. M2 adds passes with each shell overlay open (palette,
 * capture, notifications, shortcuts; the drawer on mobile). M6 adds phone-only passes over the
 * object page's sheets and All objects' selection mode.
 */

const THEMES = ['dark', 'light'] as const;
const AUTH_ROUTES = [
  '/', '/objects', '/objects/new', '/today', '/notifications', '/search', '/settings', '/trash', '/prompts',
  '/snippets', '/templates',
  '/settings/profile', '/settings/appearance', '/settings/domains-tags', '/settings/ai',
  '/settings/integrations', '/settings/activity', '/settings/data', '/settings/data/import',
] as const;
/**
 * Phone only: the You hub (M11). On desktop /you redirects to /settings/profile, which
 * AUTH_ROUTES already covers.
 */
const MOBILE_ROUTES = ['/you'] as const;
/** The page each shell overlay pass opens its overlay over. */
const OVERLAY_ROUTE = '/trash';
const STRICT = process.env.A11Y_STRICT === '1';

type AxeSummary = {
  route: string;
  theme: string;
  serious: number;
  critical: number;
  ids: string[];
  /** Serious and critical rules only, with the first few node targets of each. */
  failing: Array<{ id: string; impact: string; targets: string[] }>;
};

const TARGETS_PER_RULE = 3;

/** Something opened over a loaded route; `open` resolves once it is shown. */
type Overlay = { label: string; open: (page: Page) => Promise<void> };

/**
 * `overlay`, if given, is opened over the loaded route (its `open` resolves once it is shown); the
 * pass is then reported as `route + label`.
 */
async function runAxe(
  page: Page,
  route: string,
  theme: string,
  results: AxeSummary[],
  overlay?: Overlay,
) {
  await page.addInitScript((t) => localStorage.setItem('pks-theme', t), theme);
  await page.goto(route);
  await page.locator('main').first().waitFor({ state: 'visible', timeout: 15_000 });
  await settleAnimations(page);
  if (overlay) {
    await overlay.open(page);
    await settleAnimations(page);
  }
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const summary: AxeSummary = {
    route: overlay ? `${route} + ${overlay.label}` : route,
    theme,
    serious: violations.filter((v) => v.impact === 'serious').length,
    critical: violations.filter((v) => v.impact === 'critical').length,
    ids: [...new Set(violations.map((v) => v.id))],
    failing: violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => ({
        id: v.id,
        impact: v.impact ?? '',
        targets: v.nodes.slice(0, TARGETS_PER_RULE).map((n) => n.target.join(' ')),
      })),
  };
  results.push(summary);
  console.log(
    `[axe] ${summary.route} (${theme}): ${summary.serious} serious, ${summary.critical} critical` +
      (summary.ids.length ? ` — ${summary.ids.join(', ')}` : ''),
  );
}

/** Fails once, listing every failing pass (route, theme, rules and their first targets). */
function expectStrict(results: AxeSummary[]) {
  if (!STRICT) return;
  const failed = results.filter((r) => r.serious + r.critical > 0);
  const report = failed
    .map((r) =>
      [`${r.route} (${r.theme}): ${r.serious} serious, ${r.critical} critical`]
        .concat(r.failing.map((f) => `  ${f.id} [${f.impact}]: ${f.targets.join(' | ')}`))
        .join('\n'),
    )
    .join('\n');
  expect(failed.length, `axe serious/critical violations in ${failed.length} pass(es):\n${report}`).toBe(0);
}

test('authenticated routes, both themes', async ({ page, isMobile }) => {
  // About 44 passes (21 routes, + /you on a phone, x 2 themes).
  test.setTimeout(240_000);
  const { id } = await createObject('Axe smoke target');
  const results: AxeSummary[] = [];
  for (const theme of THEMES) {
    for (const route of ['/', `/objects/${id}`, ...AUTH_ROUTES, ...(isMobile ? MOBILE_ROUTES : [])]) {
      await runAxe(page, route, theme, results);
      // The hub itself was checked, not the desktop redirect.
      if (route === '/you') await expect(page.getByRole('link', { name: 'Domains & tags' })).toBeVisible();
    }
  }
  await test.info().attach('axe-report', {
    body: JSON.stringify(results, null, 2),
    contentType: 'application/json',
  });
  expectStrict(results);
});

const shown = async (overlay: Locator) => {
  await overlay.waitFor({ state: 'visible', timeout: 15_000 });
};

/** Overlays opened from the keyboard (they work in both projects) or, desktop only, the top bar. */
const OVERLAYS: Array<{ label: string; mobile: boolean; desktop: boolean; open: (page: Page) => Promise<void> }> = [
  {
    label: 'command palette',
    mobile: true,
    desktop: true,
    open: async (page) => {
      await page.keyboard.press('ControlOrMeta+K');
      await shown(page.getByRole('dialog', { name: 'Command palette' }));
    },
  },
  {
    label: 'quick capture',
    mobile: true,
    desktop: true,
    open: async (page) => {
      await page.keyboard.press('ControlOrMeta+Shift+Q');
      await shown(page.getByRole('dialog', { name: 'Quick capture' }));
      // The form is lazy: wait for it, not the loading state.
      await shown(page.getByRole('textbox', { name: 'Title' }));
    },
  },
  {
    label: 'notifications',
    mobile: false, // the bell is in the top bar, which is desktop only
    desktop: true,
    open: async (page) => {
      await page.getByRole('button', { name: /^Notifications/ }).click();
      await shown(page.getByRole('dialog', { name: 'Notifications' }));
    },
  },
  {
    label: 'keyboard shortcuts',
    mobile: true,
    desktop: true,
    open: async (page) => {
      // `?` is ignored while typing: make sure no field has focus.
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await page.keyboard.press('?');
      await shown(page.getByRole('dialog', { name: 'Keyboard shortcuts' }));
    },
  },
];

test('overlays open, both themes', async ({ page, isMobile }) => {
  test.setTimeout(120_000);
  const results: AxeSummary[] = [];
  for (const theme of THEMES) {
    for (const overlay of OVERLAYS.filter((o) => (isMobile ? o.mobile : o.desktop))) {
      await runAxe(page, OVERLAY_ROUTE, theme, results, overlay);
    }
  }
  await test.info().attach('axe-report', {
    body: JSON.stringify(results, null, 2),
    contentType: 'application/json',
  });
  expectStrict(results);
});

/**
 * Phone only (M6): states that need a tap after the route loads, each over its own route. The
 * object page's sheets come from its toolbar and More menu; selection mode (M48) is entered by
 * ticking a row's checkbox, the state a long press starts.
 */
const phoneStates = (objectRoute: string): Array<{ route: string; overlay: Overlay }> => [
  { route: objectRoute, overlay: { label: 'Details sheet', open: openDetailsSheet } },
  { route: objectRoute, overlay: { label: 'Connections sheet, Backlinks', open: (page) => openConnectionsSheet(page, 'Backlinks') } },
  { route: objectRoute, overlay: { label: 'Version history sheet', open: openVersionHistorySheet } },
  { route: objectRoute, overlay: { label: 'Files & export sheet', open: openFilesSheet } },
  { route: '/objects', overlay: { label: 'selection mode', open: startSelection } },
];

test('phone sheets and selection mode, both themes', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone only: desktop has the side panel and no selection header');
  // 10 passes (5 states x 2 themes), each loading its route.
  test.setTimeout(180_000);
  // Its own object: the sheets open over it, and /objects has at least this row.
  const { id } = await createObject('Axe phone sheets target');
  const results: AxeSummary[] = [];
  for (const theme of THEMES) {
    for (const { route, overlay } of phoneStates(`/objects/${id}`)) {
      await runAxe(page, route, theme, results, overlay);
    }
  }
  await test.info().attach('axe-report', {
    body: JSON.stringify(results, null, 2),
    contentType: 'application/json',
  });
  expectStrict(results);
});

test.describe('signed out', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('login, both themes', async ({ page }) => {
    const results: AxeSummary[] = [];
    for (const theme of THEMES) {
      await runAxe(page, '/login', theme, results);
    }
    await test.info().attach('axe-report', {
      body: JSON.stringify(results, null, 2),
      contentType: 'application/json',
    });
    expectStrict(results);
  });
});
