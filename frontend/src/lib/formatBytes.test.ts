import { describe, it, expect } from 'vitest';
import { formatBytes } from './formatBytes';

describe('formatBytes', () => {
  it('uses B, KB and MB, dropping a trailing .0', () => {
    expect(formatBytes(800)).toBe('800 B');
    expect(formatBytes(640 * 1024)).toBe('640 KB');
    expect(formatBytes(2.1 * 1024 * 1024)).toBe('2.1 MB');
    expect(formatBytes(40 * 1024 * 1024)).toBe('40 MB');
  });
});
