import fs from 'node:fs';
import path from 'node:path';
import { test } from '@playwright/test';
import { settleAnimations } from './support';

/**
 * Screenshot harness for the redesign: every screen at desktop and mobile, in both themes, saved
 * to test-results/screens/<viewport>-<theme>-<name>.png for comparison with design/reference.
 * Nothing is asserted on pixels; a screen that cannot render fails the test.
 */

const AUTH_DIR = path.join(import.meta.dirname, '.auth');
const OUT_DIR = path.join(import.meta.dirname, '..', 'test-results', 'screens');

type Screen = { name: string; path: string | (() => string); user: 'seeded' | 'fresh' };

const seededObjectId = () => JSON.parse(fs.readFileSync(path.join(AUTH_DIR, 'screens-seeded-object.json'), 'utf8')).id as string;

export const SCREENS: Screen[] = [
  { name: 'home', path: '/', user: 'seeded' },
  { name: 'home-first-run', path: '/', user: 'fresh' },
  { name: 'objects', path: '/objects', user: 'seeded' },
  { name: 'objects-table', path: '/objects?layout=table', user: 'seeded' },
  { name: 'object', path: () => `/objects/${seededObjectId()}`, user: 'seeded' },
  { name: 'search', path: '/search?q=ranking', user: 'seeded' },
  { name: 'settings', path: '/settings', user: 'seeded' },
  { name: 'settings-profile', path: '/settings/profile', user: 'seeded' },
  { name: 'settings-appearance', path: '/settings/appearance', user: 'seeded' },
  { name: 'settings-domains-tags', path: '/settings/domains-tags', user: 'seeded' },
  { name: 'settings-ai', path: '/settings/ai', user: 'seeded' },
  { name: 'settings-integrations', path: '/settings/integrations', user: 'seeded' },
  { name: 'settings-activity', path: '/settings/activity', user: 'seeded' },
  { name: 'settings-data', path: '/settings/data', user: 'seeded' },
  { name: 'settings-import', path: '/settings/data/import', user: 'seeded' },
  { name: 'today', path: '/today', user: 'seeded' },
  { name: 'snippets', path: '/snippets', user: 'seeded' },
  { name: 'prompts', path: '/prompts', user: 'seeded' },
  { name: 'templates', path: '/templates', user: 'seeded' },
  { name: 'trash', path: '/trash', user: 'seeded' },
  // The You hub is mobile; desktop redirects it to /settings/profile.
  { name: 'you', path: '/you', user: 'seeded' },
];

const VIEWPORTS = [
  { name: 'desktop', viewport: { width: 1440, height: 900 }, mobile: false },
  { name: 'mobile', viewport: { width: 375, height: 812 }, mobile: true },
] as const;
const THEMES = ['dark', 'light'] as const;

for (const vp of VIEWPORTS) {
  for (const theme of THEMES) {
    for (const screen of SCREENS) {
      test.describe(`${vp.name} ${theme}`, () => {
        test.use({
          viewport: vp.viewport,
          isMobile: vp.mobile,
          hasTouch: vp.mobile,
          storageState: path.join(AUTH_DIR, `screens-${screen.user}.json`),
        });

        test(screen.name, async ({ page }) => {
          // Turnstile's challenge iframe (Settings) keeps the network busy, so
          // networkidle never arrives. Screenshots don't need the widget.
          await page.route('https://challenges.cloudflare.com/**', (route) => route.abort());
          await page.addInitScript((t) => localStorage.setItem('pks-theme', t), theme);
          await page.goto(typeof screen.path === 'function' ? screen.path() : screen.path);
          await page.locator('main').first().waitFor({ state: 'visible', timeout: 15_000 });
          await page.waitForLoadState('networkidle');
          await settleAnimations(page);
          fs.mkdirSync(OUT_DIR, { recursive: true });
          await page.screenshot({ path: path.join(OUT_DIR, `${vp.name}-${theme}-${screen.name}.png`), fullPage: true });
        });
      });
    }
  }
}
