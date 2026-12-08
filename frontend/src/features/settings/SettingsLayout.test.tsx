import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { renderWithClient } from '../../test/queryTestUtils';
import { stubMatchMedia } from '../../test/matchMedia';
import { axeWcagViolations } from '../../test/axe';
import { ToastProvider } from '../../components/ui/Toaster';

vi.mock('../../lib/supabase', async () => {
  const { mockSupabase } = await import('../../test/supabaseMock');
  return { supabase: mockSupabase().client };
});
vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1', email: 'me@example.com', displayName: 'Me', timezone: 'UTC', storedTimezone: 'UTC' }, profileLoaded: true, refreshUser: async () => {} }),
}));
vi.mock('../../context/ThemeContext', () => ({ useTheme: () => ({ theme: 'dark', resolvedTheme: 'dark', setTheme: () => {} }) }));
vi.mock('../../data/authUser', () => ({ useEmailConfirmed: () => true }));
vi.mock('../../data/integrations', () => ({
  useIntegrationsList: () => ({ data: [], isPending: false, error: null, refetch: () => {} }),
  invalidateIntegrations: async () => {},
}));

import SettingsLayout from './SettingsLayout';

const SECTIONS = ['Profile', 'Appearance', 'Domains & tags', 'AI', 'Integrations', 'Activity log', 'Data & import'];

function Where() {
  const { pathname } = useLocation();
  return <output data-testid="where">{pathname}</output>;
}

const renderAt = (path: string) =>
  renderWithClient(
    <ToastProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/settings/*" element={<SettingsLayout />} />
        </Routes>
        <Where />
      </MemoryRouter>
    </ToastProvider>,
  );

const subNav = () => screen.getByRole('navigation', { name: 'Settings' });

beforeEach(() => {
  stubMatchMedia(() => false);
  // Profile's timezone select lists every zone the runtime knows (~420 options), which makes axe
  // in jsdom take seconds. A short list keeps the same markup.
  vi.spyOn(Intl, 'supportedValuesOf').mockReturnValue(['Africa/Accra', 'Europe/Berlin']);
});
afterEach(() => vi.restoreAllMocks());

describe('SettingsLayout (desktop)', () => {
  it('/settings redirects to /settings/profile', async () => {
    renderAt('/settings');
    expect(await screen.findByRole('heading', { level: 2, name: 'Profile' })).toBeInTheDocument();
    expect(screen.getByTestId('where').textContent).toBe('/settings/profile');
  });

  it('has one "Settings" h1', async () => {
    renderAt('/settings/ai');
    expect(await screen.findByRole('heading', { level: 2, name: 'AI' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Settings']);
  });

  it('the sub-nav lists the 7 sections in order and marks the current one', async () => {
    renderAt('/settings/ai');
    await screen.findByRole('heading', { level: 2, name: 'AI' });
    const links = within(subNav()).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(SECTIONS);
    expect(links.map((l) => l.getAttribute('href'))).toEqual([
      '/settings/profile', '/settings/appearance', '/settings/domains-tags', '/settings/ai',
      '/settings/integrations', '/settings/activity', '/settings/data',
    ]);
    const current = links.filter((l) => l.getAttribute('aria-current') === 'page');
    expect(current.map((l) => l.textContent)).toEqual(['AI']);
  });

  it('an unknown section redirects to profile', async () => {
    renderAt('/settings/nope');
    expect(await screen.findByRole('heading', { level: 2, name: 'Profile' })).toBeInTheDocument();
    expect(screen.getByTestId('where').textContent).toBe('/settings/profile');
  });

  it('/settings/integrations shows Webhooks, whose "Add webhook" opens the form', async () => {
    renderAt('/settings/integrations');
    expect(await screen.findByRole('heading', { level: 2, name: 'Webhooks' })).toBeInTheDocument();
    expect(within(subNav()).getByRole('link', { name: 'Integrations' })).toHaveAttribute('aria-current', 'page');
    fireEvent.click(screen.getByRole('button', { name: 'Add webhook' }));
    const dialog = screen.getByRole('dialog', { name: 'Add webhook' });
    expect(within(dialog).getByRole('textbox', { name: 'Name' })).toBeInTheDocument();
    expect(within(dialog).getByRole('textbox', { name: 'Webhook URL' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Add webhook' })).toBeInTheDocument();
  });

  it('/settings/data/import shows the import controls with "Data & import" current', async () => {
    renderAt('/settings/data/import');
    expect(await screen.findByRole('heading', { level: 2, name: 'Import' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Markdown' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'CSV' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeInTheDocument();
    const current = within(subNav()).getAllByRole('link').filter((l) => l.getAttribute('aria-current') === 'page');
    expect(current.map((l) => l.textContent)).toEqual(['Data & import']);
  });

  it('/settings/data links to the import wizard', async () => {
    renderAt('/settings/data');
    expect(await screen.findByRole('heading', { level: 2, name: 'Data & import' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Import notes/ })).toHaveAttribute('href', '/settings/data/import');
    expect(screen.getByRole('heading', { name: 'Export & backup' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Install app' })).toBeInTheDocument();
  });

  it('every setting from the old page is still reachable', async () => {
    const expectations: Array<[string, string[]]> = [
      ['/settings/profile', ['Password']],
      ['/settings/domains-tags', ['Domains', 'Tags']],
      ['/settings/ai', ['Your API keys', 'Add a key']],
    ];
    for (const [path, cards] of expectations) {
      const { unmount } = renderAt(path);
      for (const name of cards) expect(await screen.findByRole('region', { name })).toBeInTheDocument();
      unmount();
    }
    const profile = renderAt('/settings/profile');
    for (const name of ['Name', 'Email']) expect(await screen.findByRole('textbox', { name })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Timezone' })).toBeInTheDocument();
    profile.unmount();
    renderAt('/settings/appearance');
    expect(await screen.findByRole('group', { name: 'Theme' })).toBeInTheDocument();
  });

  it('has no back link on desktop', async () => {
    renderAt('/settings/ai');
    await screen.findByRole('heading', { level: 2, name: 'AI' });
    expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull();
  });

  it('passes the axe WCAG rules (serious and critical)', async () => {
    renderAt('/settings/profile');
    await screen.findByRole('heading', { level: 2, name: 'Profile' });
    expect(await axeWcagViolations(document.body)).toEqual([]);
  });

  it.each([
    ['/settings/integrations', 'Webhooks'],
    ['/settings/activity', 'Activity log'],
    ['/settings/data/import', 'Import'],
  ])('%s passes the axe WCAG rules (serious and critical)', async (path, h2) => {
    renderAt(path);
    await screen.findByRole('heading', { level: 2, name: h2 });
    expect(await axeWcagViolations(document.body)).toEqual([]);
  });
});

describe('SettingsLayout (mobile)', () => {
  beforeEach(() => {
    stubMatchMedia(() => true);
  });

  it('/settings shows the list of 7 sections instead of redirecting', async () => {
    renderAt('/settings');
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
    const links = within(subNav()).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(SECTIONS);
    expect(screen.getByTestId('where').textContent).toBe('/settings');
  });

  it('a section shows its content without the list', async () => {
    renderAt('/settings/ai');
    expect(await screen.findByRole('heading', { level: 2, name: 'AI' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Settings' })).toBeNull();
  });

  it('a section has a "Settings" back link to the list', async () => {
    renderAt('/settings/ai');
    await screen.findByRole('heading', { level: 2, name: 'AI' });
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings');
  });

  it('the list itself has no back link', () => {
    renderAt('/settings');
    expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull();
  });
});
