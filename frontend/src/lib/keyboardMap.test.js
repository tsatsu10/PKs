import { describe, it, expect } from 'vitest';
import { ariaKeyshortcuts, modKey } from './keyboardMap';

describe('ariaKeyshortcuts', () => {
  it('maps Kbd key names to aria-keyshortcuts', () => {
    const mod = modKey === '⌘' ? 'Meta' : 'Control';
    expect(ariaKeyshortcuts(['mod', 'K'])).toBe(`${mod}+K`);
    expect(ariaKeyshortcuts(['alt', '1'])).toBe('Alt+1');
    expect(ariaKeyshortcuts(['mod', 'shift', 'q'])).toBe(`${mod}+Shift+Q`);
    expect(ariaKeyshortcuts(['/'])).toBe('/');
  });
});
