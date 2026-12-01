import { test, expect } from 'vitest';
import { slugBoard } from '../../scripts/export-design-refs.mjs';

test('slugBoard', () => {
  expect(slugBoard('02 · Home')).toBe('02-home');
  expect(slugBoard('L05b · Command palette — empty, no results, offline (light)')).toBe('l05b-command-palette-empty-no-results-offline-light');
  expect(slugBoard('Mobile / Tab bar')).toBe('mobile-tab-bar');
  expect(slugBoard('Settings: AI')).toBe('settings-ai');
});
