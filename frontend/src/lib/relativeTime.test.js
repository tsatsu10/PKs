import { describe, it, expect, vi, afterEach } from 'vitest';
import { formatRelativeTime } from './relativeTime';

afterEach(() => vi.useRealTimers());

describe('formatRelativeTime', () => {
  it('counts back in minutes, hours and days, then shows the date', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-01T12:00:00Z'));
    expect(formatRelativeTime(undefined)).toBe('');
    expect(formatRelativeTime('2026-12-01T11:59:40Z')).toBe('Just now');
    expect(formatRelativeTime('2026-12-01T11:15:00Z')).toBe('45m ago');
    expect(formatRelativeTime('2026-12-01T07:00:00Z')).toBe('5h ago');
    expect(formatRelativeTime('2026-11-28T12:00:00Z')).toBe('3d ago');
    expect(formatRelativeTime('2026-11-01T12:00:00Z')).toBe(new Date('2026-11-01T12:00:00Z').toLocaleDateString(undefined, { month: 'short', day: 'numeric' }));
  });
});
