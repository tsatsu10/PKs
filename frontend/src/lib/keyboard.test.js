import { describe, it, expect } from 'vitest';
import { isCaptureShortcut, isPaletteShortcut, isTypingTarget } from './keyboard';

describe('isTypingTarget', () => {
  it('is true for text fields', () => {
    expect(isTypingTarget(document.createElement('input'))).toBe(true);
    expect(isTypingTarget(document.createElement('textarea'))).toBe(true);
    expect(isTypingTarget(document.createElement('select'))).toBe(true);
  });

  it('is true inside a contenteditable editor (BlockNote/ProseMirror)', () => {
    const editor = document.createElement('div');
    editor.setAttribute('contenteditable', 'true');
    const paragraph = document.createElement('p');
    editor.appendChild(paragraph);
    document.body.appendChild(editor);
    expect(isTypingTarget(editor)).toBe(true);
    expect(isTypingTarget(paragraph)).toBe(true);
    editor.remove();
  });

  it('is false for buttons, plain elements and nothing', () => {
    expect(isTypingTarget(document.createElement('button'))).toBe(false);
    expect(isTypingTarget(document.createElement('div'))).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
    expect(isTypingTarget(undefined)).toBe(false);
  });

  it('is false inside contenteditable="false"', () => {
    const el = document.createElement('div');
    el.setAttribute('contenteditable', 'false');
    expect(isTypingTarget(el)).toBe(false);
  });
});

describe('isPaletteShortcut', () => {
  const k = (o) => ({ metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, key: 'k', ...o });
  it('is Ctrl+K or ⌘K, either case, without Shift or Alt', () => {
    expect(isPaletteShortcut(k({ ctrlKey: true }))).toBe(true);
    expect(isPaletteShortcut(k({ metaKey: true, key: 'K' }))).toBe(true);
    expect(isPaletteShortcut(k({}))).toBe(false);
    expect(isPaletteShortcut(k({ ctrlKey: true, shiftKey: true }))).toBe(false);
    expect(isPaletteShortcut(k({ ctrlKey: true, key: 'j' }))).toBe(false);
  });
});

describe('isCaptureShortcut', () => {
  const q = (o) => ({ metaKey: false, ctrlKey: false, shiftKey: true, altKey: false, key: 'Q', ...o });
  it('is Ctrl+Shift+Q or ⌘⇧Q, either case, without Alt', () => {
    expect(isCaptureShortcut(q({ ctrlKey: true }))).toBe(true);
    expect(isCaptureShortcut(q({ metaKey: true, key: 'q' }))).toBe(true);
    expect(isCaptureShortcut(q({}))).toBe(false);
    expect(isCaptureShortcut(q({ ctrlKey: true, shiftKey: false, key: 'q' }))).toBe(false);
    expect(isCaptureShortcut(q({ ctrlKey: true, altKey: true }))).toBe(false);
  });
});
