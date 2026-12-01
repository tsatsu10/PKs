import { describe, it, expect } from 'vitest';
import { ariaKeyshortcuts, getAllShortcutRows, modKey, SHORTCUT_GROUP_LABELS } from './keyboardMap';

describe('ariaKeyshortcuts', () => {
  it('maps Kbd key names to aria-keyshortcuts', () => {
    const mod = modKey === '⌘' ? 'Meta' : 'Control';
    expect(ariaKeyshortcuts(['mod', 'K'])).toBe(`${mod}+K`);
    expect(ariaKeyshortcuts(['alt', '1'])).toBe('Alt+1');
    expect(ariaKeyshortcuts(['mod', 'shift', 'q'])).toBe(`${mod}+Shift+Q`);
    expect(ariaKeyshortcuts(['/'])).toBe('/');
  });
});

describe('getAllShortcutRows', () => {
  it('puts every row in one of the three columns, with chords of key names', () => {
    const rows = getAllShortcutRows();
    expect(Object.values(SHORTCUT_GROUP_LABELS)).toEqual(['Anywhere', 'In an object', 'Lists']);
    for (const r of rows) {
      expect(Object.keys(SHORTCUT_GROUP_LABELS)).toContain(r.group);
      expect(r.keys.length).toBeGreaterThan(0);
    }
    expect(rows.find((r) => r.description === 'Quick capture')).toMatchObject({ group: 'anywhere', keys: [['mod', 'shift', 'Q']] });
    expect(new Set(rows.map((r) => r.description)).size).toBe(rows.length);
  });

  it('lists the All objects keys: 1/2/3 layouts, x selects; no quick-add or trailhead keys', () => {
    const lists = getAllShortcutRows().filter((r) => r.group === 'lists');
    expect(lists.find((r) => r.keys.length === 3 && r.keys[0][0] === '1')?.description).toBe('Layout: List / Gallery / Table');
    expect(lists.some((r) => r.keys.some((k) => k[0] === 'X'))).toBe(true);
    expect(lists.some((r) => r.keys.some((k) => k[0] === '/' || k[0] === 'alt'))).toBe(false);
  });
});
