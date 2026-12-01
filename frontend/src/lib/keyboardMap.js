const isMac = typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/.test(navigator.platform);
export const modKey = isMac ? '⌘' : 'Ctrl';
export const altKey = isMac ? '⌥' : 'Alt';

const ARIA_KEYS = { mod: isMac ? 'Meta' : 'Control', alt: 'Alt', shift: 'Shift' };

/**
 * `aria-keyshortcuts` for Kbd-style key names, e.g. ['mod', 'K'] -> "Control+K" (Meta on a Mac).
 * Lets a visible shortcut hint be aria-hidden without the shortcut being lost.
 * @param {string[]} keys
 */
export function ariaKeyshortcuts(keys) {
  return keys.map((k) => ARIA_KEYS[k.toLowerCase()] ?? (k.length === 1 ? k.toUpperCase() : k)).join('+');
}

/** The shortcuts dialog's three columns, in order. */
export const SHORTCUT_GROUP_LABELS = { anywhere: 'Anywhere', object: 'In an object', lists: 'Lists' };

/**
 * `keys` lists the ways to press a shortcut: each is a chord of Kbd key names ('mod' is Ctrl or ⌘),
 * so every key gets its own box. `group` is its column in the shortcuts dialog.
 * @typedef {{ group: keyof typeof SHORTCUT_GROUP_LABELS, keys: string[][], description: string }} ShortcutRow
 * @type {ShortcutRow[]}
 */
const SHORTCUT_ROWS = [
  { group: 'anywhere', keys: [['mod', 'K']], description: 'Search or run a command' },
  { group: 'anywhere', keys: [['mod', 'shift', 'Q']], description: 'Quick capture' },
  { group: 'anywhere', keys: [['mod', 'N']], description: 'New object' },
  { group: 'anywhere', keys: [['mod', 'shift', 'S']], description: 'Search page' },
  { group: 'anywhere', keys: [['?']], description: 'Shortcuts (not while typing)' },
  { group: 'object', keys: [['mod', 'shift', 'R']], description: 'Run prompt' },
  { group: 'lists', keys: [['J'], ['K'], ['↓'], ['↑']], description: 'Move down / up' },
  { group: 'lists', keys: [['mod', '['], ['mod', ']']], description: 'Previous / next page' },
  { group: 'lists', keys: [['/']], description: 'Quick add on Home, or focus search' },
  { group: 'lists', keys: [['1'], ['2'], ['3']], description: 'View: Stream / Cards / Table' },
  { group: 'lists', keys: [['alt', '1'], ['alt', '2'], ['alt', '3']], description: 'Open Resume / Pending / Spark' },
  { group: 'lists', keys: [['Esc']], description: 'Clear selection or close panel' },
];

/** Every shortcut row, for the shortcuts dialog (single source of truth). */
export function getAllShortcutRows() {
  return SHORTCUT_ROWS;
}
