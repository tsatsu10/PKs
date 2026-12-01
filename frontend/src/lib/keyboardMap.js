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

/**
 * The shortcuts dialog's rows, in its three columns. `keys` lists the ways to press it: each is a
 * chord of Kbd key names ('mod' is Ctrl or ⌘), so every key gets its own box.
 * @typedef {{ keys: string[][], description: string }} ShortcutRow
 * @type {{ id: 'anywhere' | 'object' | 'lists', label: string, rows: ShortcutRow[] }[]}
 */
export const SHORTCUT_GROUPS = [
  {
    id: 'anywhere',
    label: 'Anywhere',
    rows: [
      { keys: [['mod', 'K']], description: 'Search or run a command' },
      { keys: [['mod', 'shift', 'Q']], description: 'Quick capture' },
      { keys: [['mod', 'N']], description: 'New object' },
      { keys: [['mod', 'shift', 'S']], description: 'Search page' },
      { keys: [['?']], description: 'Shortcuts (not while typing)' },
    ],
  },
  {
    id: 'object',
    label: 'In an object',
    rows: [
      { keys: [['mod', 'shift', 'R']], description: 'Run prompt' },
    ],
  },
  {
    id: 'lists',
    label: 'Lists',
    rows: [
      { keys: [['J'], ['K'], ['↓'], ['↑']], description: 'Move down / up' },
      { keys: [['mod', '['], ['mod', ']']], description: 'Previous / next page' },
      { keys: [['/']], description: 'Quick add on Home, or focus search' },
      { keys: [['1'], ['2'], ['3']], description: 'View: Stream / Cards / Table' },
      { keys: [['alt', '1'], ['alt', '2'], ['alt', '3']], description: 'Open Resume / Pending / Spark' },
      { keys: [['Esc']], description: 'Clear selection or close panel' },
    ],
  },
];

/** Every row, all groups. */
export function getAllShortcutRows() {
  return SHORTCUT_GROUPS.flatMap((g) => g.rows);
}
