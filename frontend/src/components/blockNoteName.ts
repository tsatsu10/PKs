/**
 * BlockNote `domAttributes` that name the content area. TipTap gives the contenteditable
 * role="textbox", and a textbox needs its own accessible name (axe aria-input-field-name);
 * a label on a wrapping div doesn't count.
 */
export const CONTENT_NAME = { editor: { 'aria-label': 'Content' } };
