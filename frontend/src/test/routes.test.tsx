import { describe, it, expect, vi } from 'vitest';
import type { ReactNode } from 'react';
import { Suspense } from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

// The real client throws at import without VITE_SUPABASE_* (CI has no .env); routing never calls it.
vi.mock('../lib/supabase', () => ({ supabase: {} }));
// Routing only: every page is a stub that names itself, and the auth gate lets everyone in.
vi.mock('../components/ProtectedRoute', () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('../features/shell/AppShell', async () => {
  const { Outlet } = await import('react-router-dom');
  return { default: () => <Outlet /> };
});
const stub = (name: string) => ({ default: () => <h1>{name}</h1> });
vi.mock('../features/objects/AllObjectsPage', () => stub('All objects'));
vi.mock('../features/home/HomePage', () => stub('Home'));
vi.mock('../pages/ObjectNew', () => stub('New object'));
vi.mock('../pages/QuickCapture', () => stub('Quick capture'));
vi.mock('../features/object/ObjectPage', () => stub('Object'));
vi.mock('../pages/PromptBank', () => stub('Prompts'));
vi.mock('../pages/Templates', () => stub('Templates'));
vi.mock('../pages/Notifications', () => stub('Notifications'));
vi.mock('../pages/PasteBin', () => stub('Paste bin'));
vi.mock('../pages/Journal', () => stub('Journal'));
vi.mock('../pages/Search', () => stub('Search objects'));
vi.mock('../pages/Trash', () => stub('Trash'));
vi.mock('../features/shell/YouHub', () => stub('You'));
// Settings: the real layout (one "Settings" h1 and the sub-nav); each section is a stub h2.
const section = (name: string) => ({ default: () => <h2>{name}</h2> });
vi.mock('../features/settings/sections/ProfileSection', () => section('Profile'));
vi.mock('../features/settings/sections/AppearanceSection', () => section('Appearance'));
vi.mock('../features/settings/sections/DomainsTagsSection', () => section('Domains & tags'));
vi.mock('../features/settings/sections/AiSection', () => section('AI'));
vi.mock('../features/settings/sections/IntegrationsSection', () => section('Integrations'));
vi.mock('../features/settings/sections/ActivitySection', () => section('Activity log'));
vi.mock('../features/settings/sections/DataSection', () => section('Data & import'));
vi.mock('../features/settings/sections/ImportWizardSection', () => section('Import'));

import { protectedLayoutRoute } from '../routeConfig';

function Where() {
  const { pathname, search, hash } = useLocation();
  return <output data-testid="where">{`${pathname}${search}${hash}`}</output>;
}

function renderAt(entry: string) {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Suspense fallback={null}>
        <Routes>
          <Route element={protectedLayoutRoute.element}>
            {protectedLayoutRoute.children.map(({ path, element }) => (
              <Route key={path} path={path} element={element} />
            ))}
          </Route>
        </Routes>
      </Suspense>
      <Where />
    </MemoryRouter>,
  );
}

describe('legacy redirects', () => {
  it.each([
    ['/journal', '/today', 'Journal'],
    ['/paste', '/snippets', 'Paste bin'],
    ['/integrations', '/settings/integrations', 'Integrations'],
    ['/audit-logs', '/settings/activity', 'Activity log'],
    ['/import', '/settings/data/import', 'Import'],
  ])('%s lands on %s with the query and hash kept', async (from, to, heading) => {
    renderAt(`${from}?x=1#h`);
    expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent(`${to}?x=1#h`);
  });
});

describe('home route', () => {
  it('sends dashboard filter links to /objects with the same query', async () => {
    renderAt('/?updated=7d&q=a');
    expect(await screen.findByRole('heading', { name: 'All objects' })).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('/objects?updated=7d&q=a');
  });

  it.each(['view=v1', 'layout=table', 'domain=d1', 'tag=t1'])('sends /?%s to /objects', async (query) => {
    renderAt(`/?${query}`);
    expect(await screen.findByRole('heading', { name: 'All objects' })).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent(`/objects?${query}`);
  });

  it('renders Home on /', async () => {
    renderAt('/');
    expect(await screen.findByRole('heading', { name: 'Home' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'All objects' })).toBeNull();
    expect(screen.getByTestId('where').textContent).toBe('/');
  });

  it('/?q=a still redirects to All objects', async () => {
    renderAt('/?q=a');
    expect(await screen.findByRole('heading', { name: 'All objects' })).toBeInTheDocument();
    expect(screen.getByTestId('where').textContent).toBe('/objects?q=a');
  });
});

describe('new routes', () => {
  it.each([
    ['/settings/integrations', 'Integrations'],
    ['/settings/activity', 'Activity log'],
    ['/settings/data/import', 'Import'],
    ['/settings/ai', 'AI'],
  ])('%s renders the %s section under the one "Settings" h1', async (path, heading) => {
    renderAt(path);
    expect(await screen.findByRole('heading', { level: 2, name: heading })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Settings']);
    expect(screen.getByTestId('where').textContent).toBe(path);
  });

  it('/you renders the You hub', async () => {
    renderAt('/you');
    expect(await screen.findByRole('heading', { name: 'You' })).toBeInTheDocument();
    expect(screen.getByTestId('where').textContent).toBe('/you');
  });

  it('/settings goes to the Profile section on desktop', async () => {
    renderAt('/settings');
    expect(await screen.findByRole('heading', { level: 2, name: 'Profile' })).toBeInTheDocument();
    expect(screen.getByTestId('where').textContent).toBe('/settings/profile');
  });

  it.each([
    ['/today', 'Journal'],
    ['/snippets', 'Paste bin'],
    ['/objects', 'All objects'],
    ['/objects/new', 'New object'],
    ['/objects/abc', 'Object'],
  ])('%s renders %s', async (path, heading) => {
    renderAt(path);
    expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument();
    expect(screen.getByTestId('where').textContent).toBe(path);
  });
});
