// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rgb, ratio } from './contrast.js';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..');

function cssFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return cssFiles(p);
    return p.endsWith('.css') ? [p] : [];
  });
}
const allCss = cssFiles(SRC).map((file) => ({ file, text: readFileSync(file, 'utf8') }));

const tokensCss = readFileSync(join(SRC, 'styles', 'tokens.css'), 'utf8');

function tokenBlock(re) {
  const m = tokensCss.match(re);
  if (!m) throw new Error(`token block not found: ${re}`);
  return Object.fromEntries([...m[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(([, k, v]) => [k, v.trim()]));
}
// tokens.css: core palette, then the dark theme's semantic tokens, then the light theme's.
const core = tokenBlock(/^:root\s*\{([^}]*)\}/m);
const dark = { ...core, ...tokenBlock(/:root,\s*\[data-theme="dark"\]\s*\{([^}]*)\}/) };
const light = { ...dark, ...tokenBlock(/\[data-theme="light"\]\s*\{([^}]*)\}/) };

/** A token's colour in a theme, following var() references down to the palette. */
function t(theme, name) {
  let value = theme[name];
  for (let i = 0; i < 5 && value && value.startsWith('var('); i++) value = theme[value.slice(4, -1).trim()];
  if (!value || !value.startsWith('#')) throw new Error(`${name} does not resolve to a colour`);
  return rgb(value);
}

// Part 3 moved every page from hand-tuned legacy variables onto these pairs; each must hold in both themes.
const THEMES = [['dark', dark], ['light', light]];
const TEXT_ON_SURFACE = [
  ['--pks-text-primary', '--pks-bg-app'],
  ['--pks-text-primary', '--pks-surface-card'],
  ['--pks-text-primary', '--pks-surface-raised'],
  ['--pks-text-secondary', '--pks-bg-app'],
  ['--pks-text-secondary', '--pks-surface-card'],
  ['--pks-text-secondary', '--pks-surface-raised'],
  ['--pks-text-muted', '--pks-bg-app'],
  ['--pks-text-muted', '--pks-surface-card'],
  ['--pks-text-muted', '--pks-surface-raised'],
  ['--pks-text-primary', '--pks-surface-input'],
  ['--pks-accent-link', '--pks-bg-app'],
  ['--pks-accent-link', '--pks-surface-card'],
  ['--pks-text-on-accent', '--pks-accent-primary-strong'],
  ['--pks-text-on-accent', '--pks-status-danger-fill'],
  ['--pks-status-danger', '--pks-status-danger-surface'],
  ['--pks-status-success', '--pks-status-success-surface'],
  ['--pks-status-warning', '--pks-status-warning-surface'],
  ['--pks-accent-ai-text', '--pks-accent-ai-surface'],
  ['--pks-accent-link', '--pks-accent-selected-surface'],
  ['--pks-status-danger', '--pks-bg-app'],
  ['--pks-status-danger', '--pks-surface-card'],
  ['--pks-status-success', '--pks-surface-card'],
  ['--pks-status-warning', '--pks-surface-card'],
];

describe('text contrast meets WCAG AA (4.5:1)', () => {
  describe.each(THEMES)('%s theme', (_name, theme) => {
    it.each(TEXT_ON_SURFACE)('%s on %s', (fg, bg) => {
      expect(ratio(t(theme, fg), t(theme, bg))).toBeGreaterThanOrEqual(4.5);
    });
  });
});

describe('rules that set both a text colour and a background token', () => {
  // The list above covers the pairs the system intends; this covers the pairs rules actually use.
  const pairs = allCss.flatMap(({ file, text }) =>
    [...text.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap((m) => {
      const fg = m[2].match(/(?:^|[\s;])color:\s*var\((--pks-[\w-]+)\)\s*;/)?.[1];
      const bg = m[2].match(/background(?:-color)?:\s*var\((--pks-[\w-]+)\)\s*;/)?.[1];
      return fg && bg ? [{ where: `${file.slice(SRC.length + 1)}: ${m[1].trim().split(/\n/).pop()}`, fg, bg }] : [];
    }));

  it('finds the pairs', () => {
    expect(pairs.length).toBeGreaterThan(20);
  });

  it.each(THEMES)('meet 4.5:1 in the %s theme', (_name, theme) => {
    // Translucent tokens (rgba) depend on what is under them; only solid pairs are measured.
    const solid = (name) => { try { return t(theme, name); } catch { return null; } };
    const bad = pairs
      .filter((p) => solid(p.fg) && solid(p.bg))
      .map((p) => ({ ...p, r: ratio(t(theme, p.fg), t(theme, p.bg)) }))
      .filter((p) => p.r < 4.5)
      .map((p) => `${p.where} (${p.fg} on ${p.bg}: ${p.r.toFixed(2)})`);
    expect(bad).toEqual([]);
  });
});

describe('stylesheet hygiene', () => {
  it('every var() without a fallback refers to a defined custom property', () => {
    const defined = new Set(allCss.flatMap(({ text }) => [...text.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1])));
    const missing = allCss.flatMap(({ file, text }) =>
      [...text.matchAll(/var\(\s*(--[\w-]+)\s*\)/g)]
        .map((m) => m[1])
        .filter((name) => !defined.has(name) && !/^--(bn|mantine)-/.test(name))
        .map((name) => `${name} in ${file.slice(SRC.length + 1)}`));
    expect(missing).toEqual([]);
  });
  it('--pks-accent-primary is never text or the fill under on-accent text', () => {
    // White on pink-500 is 3.5:1 in the dark theme and pink-600 on the light page is under 4.5:1.
    // Text uses --pks-accent-link; fills under --pks-text-on-accent use --pks-accent-primary-strong.
    const bad = [];
    for (const { file, text } of allCss) {
      const css = text.replace(/\/\*[\s\S]*?\*\//g, '');
      for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const body = m[2];
        const asText = /(^|[\s;])color:\s*var\(--pks-accent-primary\)/.test(body);
        const underText = /background(-color)?:\s*var\(--pks-accent-primary\)/.test(body) && /(^|[\s;])color:\s*var\(--pks-text-on-accent\)/.test(body);
        if (asText || underText) bad.push(`${file.slice(SRC.length + 1)}: ${m[1].trim().split('\n').pop()}`);
      }
    }
    expect(bad).toEqual([]);
  });
  it('no :focus-visible rule removes the outline', () => {
    const offenders = allCss.flatMap(({ file, text }) =>
      [...text.matchAll(/([^{}]*:focus-visible[^{}]*)\{([^}]*)\}/g)]
        .filter((m) => /outline:\s*(none|0)\b/.test(m[2]))
        .map((m) => `${m[1].trim()} in ${file.slice(SRC.length + 1)}`));
    expect(offenders).toEqual([]);
  });
  it('no media query uses var(), which browsers ignore', () => {
    const offenders = allCss.filter(({ text }) => /@media[^{]*var\(/.test(text)).map(({ file }) => file.slice(SRC.length + 1));
    expect(offenders).toEqual([]);
  });
});

describe('layout, elevation and motion tokens', () => {
  const derived = readFileSync(join(SRC, 'styles', 'derived.css'), 'utf8');
  const LAYOUT = ['sidebar', 'topbar', 'gutter', 'measure', 'object-panel', 'settings-nav', 'mobile-gutter', 'mobile-text-gutter'];
  it.each(LAYOUT)('layout token %s defined', (name) => {
    expect(derived).toMatch(new RegExp(`--pks-layout-${name}:\\s*\\d+px`));
  });
  it('reduced motion zeroes pks motion', () => {
    const block = derived.match(/@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?\})\s*\}/)?.[1] ?? '';
    expect(block).toMatch(/--pks-motion-fast:\s*0ms/);
    expect(block).toMatch(/--pks-motion-sheet:\s*0ms/);
  });
  it('scrim per theme', () => {
    expect(derived).toMatch(/\[data-theme="dark"\][^{]*\{[^}]*--pks-scrim:/);
    expect(derived).toMatch(/\[data-theme="light"\][^{]*\{[^}]*--pks-scrim:/);
  });
});

describe('mobile shell', () => {
  it('enables safe-area insets via viewport-fit=cover', () => {
    const html = readFileSync(join(SRC, '..', 'index.html'), 'utf8');
    expect(html).toMatch(/<meta name="viewport"[^>]*viewport-fit=cover/);
  });
  const layout = readFileSync(join(SRC, 'features', 'shell', 'AppLayout.css'), 'utf8');
  const mobile = layout.slice(layout.indexOf('@media (max-width: 768px)'));
  it('sets --mobile-nav-offset on small screens: the safe area, plus the tab bar, plus the capture bar', () => {
    const values = [...mobile.matchAll(/--mobile-nav-offset:\s*([^;]+);/g)].map((m) => m[1]);
    expect(values).toHaveLength(3);
    for (const v of values) expect(v).toContain('env(safe-area-inset-bottom');
    // From the classes AppLayout puts on <html> (no :has(), which older browsers lack).
    expect(mobile).toMatch(/:root\.pks-tabbar\s*\{\s*--mobile-nav-offset:\s*calc\(92px \+ env\(safe-area-inset-bottom/);
    expect(mobile).toMatch(/:root\.pks-capturebar\s*\{\s*--mobile-nav-offset:\s*calc\(154px \+ env\(safe-area-inset-bottom/);
    expect(layout).not.toContain(':has(');
  });
  it('dialogs ignore the bars (their full scrim covers them) and keep clear of the safe area only', () => {
    const dialog = readFileSync(join(SRC, 'components', 'ui', 'Dialog.css'), 'utf8');
    expect(dialog).not.toContain('--mobile-nav-offset');
    expect(dialog).toMatch(/\.ui-dialog-panel\s*\{[^}]*max-height:\s*calc\(100dvh[^;]*env\(safe-area-inset-bottom/);
  });
  it('the scroll fade is no taller than the room kept for the bars', () => {
    expect(layout).toMatch(/\.mobile-fade\s*\{[^}]*height:\s*var\(--mobile-nav-offset\)/);
  });
  it("a list page's main reserves the offset at the bottom", () => {
    const rule = mobile.match(/\.app-layout-main\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(rule).toMatch(/padding-bottom:[^;]*var\(--mobile-nav-offset\)/);
  });
  it('the bottom bars sit above the safe area', () => {
    expect(mobile).toMatch(/\.mobile-tabbar-row\s*\{[^}]*bottom:\s*max\(16px, env\(safe-area-inset-bottom/);
  });
});
