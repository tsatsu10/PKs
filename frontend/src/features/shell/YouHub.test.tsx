import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { stubMatchMedia } from '../../test/matchMedia';
import { axeWcagViolations } from '../../test/axe';

const h = vi.hoisted(() => ({ logout: vi.fn() }));
vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1', email: 'ana@example.com', displayName: 'Ana Kwarteng' }, logout: h.logout }),
}));

import YouHub from './YouHub';

function Where() {
  return <output data-testid="where">{useLocation().pathname}</output>;
}

const mount = () => render(
  <MemoryRouter initialEntries={['/you']}>
    <Routes>
      <Route path="/you" element={<YouHub />} />
      <Route path="/settings/profile" element={<h1>Profile</h1>} />
    </Routes>
    <Where />
  </MemoryRouter>,
);

const group = (name: string) => within(screen.getByRole('region', { name })).getAllByRole('link');

beforeEach(() => h.logout.mockClear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('YouHub (mobile)', () => {
  beforeEach(() => {
    stubMatchMedia((q) => q.includes('max-width: 768px'));
  });

  it('shows who is signed in', () => {
    mount();
    expect(screen.getByRole('heading', { level: 1, name: 'You' })).toBeInTheDocument();
    expect(screen.getByText('Ana Kwarteng')).toBeInTheDocument();
    expect(screen.getByText('ana@example.com')).toBeInTheDocument();
  });

  it('lists the Library and Settings groups, in order, with their pages', () => {
    mount();
    expect(group('Library').map((l) => [l.textContent, l.getAttribute('href')])).toEqual([
      ['Domains & tags', '/settings/domains-tags'],
      ['Prompts', '/prompts'],
      ['Snippets', '/snippets'],
      ['Templates', '/templates'],
      ['Trash', '/trash'],
    ]);
    expect(group('Settings').map((l) => [l.textContent, l.getAttribute('href')])).toEqual([
      ['Profile', '/settings/profile'],
      ['Appearance', '/settings/appearance'],
      ['AI', '/settings/ai'],
      ['Integrations', '/settings/integrations'],
      ['Activity log', '/settings/activity'],
      ['Data & import', '/settings/data'],
    ]);
    expect(screen.getByTestId('where')).toHaveTextContent('/you');
  });

  it('Sign out signs out', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(h.logout).toHaveBeenCalledTimes(1);
  });

  it('has no serious or critical axe issues', async () => {
    mount();
    expect(await axeWcagViolations(document.body)).toEqual([]);
  });
});

describe('YouHub (desktop)', () => {
  it('redirects to /settings/profile', () => {
    stubMatchMedia(() => false);
    mount();
    expect(screen.getByTestId('where')).toHaveTextContent('/settings/profile');
    expect(screen.getByRole('heading', { name: 'Profile' })).toBeInTheDocument();
  });
});
