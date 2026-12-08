import { describe, it, expect } from 'vitest';
import { accountName } from './accountName';

describe('accountName', () => {
  it('is the display name, trimmed', () => {
    expect(accountName({ displayName: '  Ana Mensah ', email: 'ana@example.com' })).toBe('Ana Mensah');
  });

  it("falls back to the email's local part when the display name is missing or blank", () => {
    expect(accountName({ email: 'ana.k@example.com' })).toBe('ana.k');
    expect(accountName({ displayName: null, email: 'ana.k@example.com' })).toBe('ana.k');
    expect(accountName({ displayName: '   ', email: 'ana.k@example.com' })).toBe('ana.k');
  });

  it('is empty with no user', () => {
    expect(accountName(null)).toBe('');
  });
});
