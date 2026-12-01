/**
 * True when keyboard input is going into a text field or rich-text editor,
 * so global single-key shortcuts (?, /, j, k, 1-3…) must not fire.
 * Checks the contenteditable attribute on ancestors because jsdom and some
 * browsers don't report isContentEditable for nested editor nodes.
 * @param {Element | null | undefined} el
 * @returns {boolean}
 */
export function isTypingTarget(el) {
  if (!el || typeof el.tagName !== 'string') return false;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return true;
  if (/** @type {HTMLElement} */ (el).isContentEditable === true) return true;
  const editable = el.closest?.('[contenteditable]');
  return editable != null && editable.getAttribute('contenteditable') !== 'false';
}

/**
 * Ctrl+K (⌘K on a Mac): the command palette, on every route and also while typing.
 * @param {{ metaKey: boolean, ctrlKey: boolean, shiftKey: boolean, altKey: boolean, key: string }} e
 * @returns {boolean}
 */
export function isPaletteShortcut(e) {
  return (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k';
}

/**
 * Ctrl+Shift+Q (⌘⇧Q on a Mac): quick capture, on every route and also while typing.
 * Either case, so Caps Lock doesn't break it.
 * @param {{ metaKey: boolean, ctrlKey: boolean, shiftKey: boolean, altKey: boolean, key: string }} e
 * @returns {boolean}
 */
export function isCaptureShortcut(e) {
  return (e.metaKey || e.ctrlKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'q';
}
