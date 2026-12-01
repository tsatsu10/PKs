import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const dir = join(__dirname, '..', 'components', 'ui');
const cssFiles = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.css')) : [];
const read = (f: string) => readFileSync(join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('components/ui CSS', () => {
  it('prefixes every ui class', () => {
    const bad: string[] = [];
    for (const f of cssFiles) {
      const css = read(f);
      // selector parts: text before each `{`, after the previous `}` or `;`
      for (const m of css.matchAll(/(^|[};])([^{};]+)\{/g)) {
        const selector = m[2];
        if (selector.trim().startsWith('@')) continue;
        for (const c of selector.matchAll(/\.([a-zA-Z][\w-]*)/g)) {
          if (!c[1].startsWith('ui-')) bad.push(`${f}: .${c[1]}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('uses only pks tokens for values', () => {
    const bad: string[] = [];
    for (const f of cssFiles) {
      const css = read(f);
      for (const re of [/#[0-9a-fA-F]{3,8}\b/g, /\brgba?\(/g, /\bhsl\(/g, /var\(--(?!pks-|mobile-nav-offset\b)[\w-]+/g]) {
        for (const m of css.matchAll(re)) bad.push(`${f}: ${m[0]}`);
      }
    }
    expect(bad).toEqual([]);
  });
});

describe('Pagination page buttons', () => {
  it('shrinks to 34px only on a fine pointer above 768px, so touch keeps 44px', () => {
    const css = read('Pagination.css');
    const outside = css.replace(/@media[^{]*\{(?:[^{}]*\{[^}]*\})*\s*\}/g, '');
    expect(outside).not.toMatch(/min-(width|height):\s*34px/);
    expect(css).toMatch(/@media \(pointer: fine\) and \(min-width: 769px\)\s*\{\s*\.ui-pagination-pages \.ui-button\s*\{[^}]*min-height: 34px/);
    const button = read('Button.css');
    const touch = button.match(/@media \(pointer: coarse\), \(max-width: 768px\)\s*\{[\s\S]*?\}\s*\}/)?.[0] ?? '';
    expect(touch).toContain('.ui-button--sm');
    expect(touch).toContain('min-height: var(--pks-size-touch-target)');
  });
});

describe('Chip remove target (A11)', () => {
  it('gives chip remove a 24px minimum box', () => {
    const css = read('Chip.css');
    const rule = css.match(/\.ui-chip-remove\s*\{[^}]*\}/)?.[0] ?? '';
    expect(rule).toContain('min-width: var(--pks-size-min-target)');
    expect(rule).toContain('min-height: var(--pks-size-min-target)');
    const coarse = css.match(/@media \(pointer: coarse\)\s*\{[\s\S]*?\}\s*\}/)?.[0] ?? '';
    expect(coarse).toContain('.ui-chip-remove');
    expect(coarse).toContain('var(--pks-size-touch-target)');
  });
});

describe('Sheet stacking', () => {
  it('positions the sheet so it paints and hit-tests above its absolutely positioned scrim', () => {
    const rule = read('Sheet.css').match(/\.ui-sheet\s*\{[^}]*\}/)?.[0] ?? '';
    expect(rule).toMatch(/position:\s*relative/);
    expect(read('Dialog.css')).toMatch(/\.ui-dialog-backdrop\s*\{[^}]*position:\s*absolute/);
  });
});
