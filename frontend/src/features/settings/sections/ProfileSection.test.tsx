import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { screen, fireEvent, within } from '@testing-library/react';
import { renderWithClient } from '../../../test/queryTestUtils';
import { ToastProvider } from '../../../components/ui/Toaster';

vi.mock('../../../lib/supabase', async () => {
  const { mockSupabase } = await import('../../../test/supabaseMock');
  return { supabase: mockSupabase().client };
});
const LONG_NAME = 'Ana-Kwartenga-'.repeat(12).slice(0, 160);
const auth = vi.hoisted(() => ({
  user: { id: 'u1', email: 'ana@example.com', displayName: '', timezone: 'Europe/Berlin', storedTimezone: 'Europe/Berlin' },
}));
vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ user: auth.user, profileLoaded: true, refreshUser: async () => {} }),
}));
const confirmed = vi.hoisted(() => ({ value: true }));
vi.mock('../../../data/authUser', () => ({ useEmailConfirmed: () => confirmed.value }));

import ProfileSection from './ProfileSection';

beforeEach(() => {
  auth.user = { ...auth.user, displayName: LONG_NAME };
  confirmed.value = true;
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ timeZone: 'Europe/Berlin' } as Intl.ResolvedDateTimeFormatOptions);
});
afterEach(() => vi.restoreAllMocks());

const renderSection = () => renderWithClient(<ToastProvider><ProfileSection /></ToastProvider>);

describe('ProfileSection', () => {
  it('shows the initials avatar and the display name, which wraps when long', () => {
    renderSection();
    const name = screen.getByText(LONG_NAME, { selector: '.settings-profile-name' });
    expect(name).toBeInTheDocument();
    // jsdom applies no CSS: check the rule that makes the name wrap instead of overflowing.
    const css = readFileSync(join(__dirname, '..', 'SettingsLayout.css'), 'utf8');
    const rule = css.match(/\.settings-profile-name\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(rule).toMatch(/overflow-wrap:\s*anywhere/);
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue(LONG_NAME);
  });

  it("with no display name, the name is the email's local part, as on every avatar (accountName)", () => {
    auth.user = { ...auth.user, displayName: '  ' };
    renderSection();
    expect(screen.getByText('ana', { selector: '.settings-profile-name' })).toBeInTheDocument();
  });

  it('the email is read-only and says when it is confirmed', () => {
    renderSection();
    const email = screen.getByRole('textbox', { name: 'Email' });
    expect(email).toHaveValue('ana@example.com');
    expect(email).toHaveAttribute('readonly');
    expect(email).toHaveAccessibleDescription(/Confirmed/);
  });

  it('says nothing about confirmation when the email is not confirmed', () => {
    confirmed.value = false;
    renderSection();
    expect(screen.queryByText(/Confirmed/)).toBeNull();
  });

  it('the timezone select shows the current value, with the hint', () => {
    renderSection();
    const tz = screen.getByRole('combobox', { name: 'Timezone' });
    expect(tz).toHaveValue('Europe/Berlin');
    expect(tz).toHaveAccessibleDescription('Used for “today”, due dates and reminders.');
  });

  it('keeps a stored zone the select would not otherwise list', () => {
    auth.user = { ...auth.user, timezone: 'US/Pacific', storedTimezone: 'US/Pacific' };
    renderSection();
    expect(screen.getByRole('combobox', { name: 'Timezone' })).toHaveValue('US/Pacific');
  });

  it('the Password card opens the existing change-password form', () => {
    renderSection();
    const card = screen.getByRole('region', { name: 'Password' });
    expect(within(card).queryByLabelText('Current password')).toBeNull();
    const open = within(card).getByRole('button', { name: 'Change password' });
    expect(open).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(open);
    expect(open).toHaveAttribute('aria-expanded', 'true');
    expect(within(card).getByLabelText('Current password')).toBeInTheDocument();
    expect(within(card).getByLabelText('New password')).toBeInTheDocument();
    expect(within(card).getByLabelText('Confirm new password')).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Update password' })).toBeDisabled();
  });
});
