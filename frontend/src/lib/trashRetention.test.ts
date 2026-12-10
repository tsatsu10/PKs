import { describe, it, expect } from 'vitest';
import { daysUntilPurge, purgeLabel } from './trashRetention';

const now = Date.parse('2026-12-31T12:00:00Z');

describe('daysUntilPurge', () => {
  it('counts whole days left, rounding up', () => {
    expect(daysUntilPurge('2026-12-31T12:00:00Z', now)).toBe(30);
    expect(daysUntilPurge('2026-12-01T13:00:00Z', now)).toBe(1);
    expect(daysUntilPurge('2026-12-01T12:00:00Z', now)).toBe(0);
  });
  it('caps at the retention period when the client clock is behind the server', () => {
    expect(daysUntilPurge('2026-12-31T13:00:00Z', now)).toBe(30);
  });
  it('stays at 0 once past due but not yet purged', () => {
    expect(daysUntilPurge('2026-11-01T00:00:00Z', now)).toBe(0);
  });
});

describe('purgeLabel', () => {
  it('words the countdown', () => {
    expect(purgeLabel(0)).toBe('Deletes today');
    expect(purgeLabel(1)).toBe('Deletes in 1 day');
    expect(purgeLabel(12)).toBe('Deletes in 12 days');
  });
});
