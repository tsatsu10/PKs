import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { stubMatchMedia } from '../../test/matchMedia';

const auth = vi.hoisted(() => ({
  user: { id: 'u1', email: 'ana@example.com', displayName: 'Ana Kwarteng' } as { id: string; email: string; displayName?: string },
  logout: vi.fn(),
}));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => auth }));
const theme = vi.hoisted(() => ({ theme: 'dark', resolvedTheme: 'dark', setTheme: vi.fn() }));
vi.mock('../../context/ThemeContext', () => ({ useTheme: () => theme }));
const capture = vi.hoisted(() => ({ openCapture: vi.fn() }));
vi.mock('../capture/CaptureContext', () => ({ useCapture: () => capture }));

import Sidebar from './Sidebar';

function Where() {
  return <output data-testid="where">{useLocation().pathname}</output>;
}

const renderAt = (path = '/', props: Partial<Parameters<typeof Sidebar>[0]> = {}) => {
  const onOpenShortcuts = vi.fn();
  const onToggleCollapsed = vi.fn();
  render(
    <MemoryRouter initialEntries={[path]}>
      <Sidebar onOpenShortcuts={onOpenShortcuts} onToggleCollapsed={onToggleCollapsed} {...props} />
      <Where />
    </MemoryRouter>,
  );
  return { onOpenShortcuts, onToggleCollapsed };
};

beforeEach(() => {
  stubMatchMedia(() => false);
  auth.user = { id: 'u1', email: 'ana@example.com', displayName: 'Ana Kwarteng' };
  theme.theme = 'dark';
});
afterEach(() => vi.restoreAllMocks());

describe('Sidebar', () => {
  it('is a nav named "Main navigation"', () => {
    renderAt();
    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument();
  });

  it('lists primary items, then a Library heading, then the library items', () => {
    renderAt();
    const nav = screen.getByRole('navigation', { name: 'Main navigation' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((a) => a.querySelector('.ui-nav-label')?.textContent)).toEqual([
      'Home', 'Search', 'All objects', 'Today', 'Domains & tags', 'Prompts', 'Snippets', 'Templates', 'Trash', 'Settings',
    ]);
    const heading = within(nav).getByRole('heading', { name: 'Library' });
    const today = within(nav).getByRole('link', { name: 'Today' });
    const domains = within(nav).getByRole('link', { name: 'Domains & tags' });
    expect(today.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(heading.compareDocumentPosition(domains) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('on /settings/domains-tags only "Domains & tags" is current', () => {
    renderAt('/settings/domains-tags');
    const current = screen.getAllByRole('link').filter((a) => a.getAttribute('aria-current') === 'page');
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveAccessibleName('Domains & tags');
  });

  it('Settings is current on its other sections', () => {
    renderAt('/settings/ai');
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Domains & tags' })).not.toHaveAttribute('aria-current');
  });

  it('Home is current only on /', () => {
    renderAt('/objects');
    expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: 'All objects' })).toHaveAttribute('aria-current', 'page');
  });

  it('renders the pinned-views slot between the primary items and Library', () => {
    renderAt('/', { pinnedViews: <div data-testid="pinned">Pinned</div> });
    const nav = screen.getByRole('navigation', { name: 'Main navigation' });
    const slot = within(nav).getByTestId('pinned');
    const today = within(nav).getByRole('link', { name: 'Today' });
    const library = within(nav).getByRole('heading', { name: 'Library' });
    expect(today.compareDocumentPosition(slot) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(slot.compareDocumentPosition(library) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('All objects is not current on a pinned view', () => {
    renderAt('/objects?view=v1');
    expect(screen.getByRole('link', { name: 'All objects' })).not.toHaveAttribute('aria-current');
  });

  it('a 60-character display name shows initials and keeps the full name in title', () => {
    const name = 'Anastasia Konadu Kwarteng-Mensah Abena Serwaa Boateng Owusus';
    expect(name).toHaveLength(60);
    auth.user = { id: 'u1', email: 'ana@example.com', displayName: name };
    renderAt();
    expect(screen.getByText('AO')).toBeInTheDocument();
    expect(screen.getByText(name)).toHaveAttribute('title', name);
  });

  it('falls back to the email local part without a display name', () => {
    auth.user = { id: 'u1', email: 'kofi.mensah@example.com' };
    renderAt();
    expect(screen.getByText('kofi.mensah')).toBeInTheDocument();
    expect(screen.getByText('kofi.mensah@example.com')).toBeInTheDocument();
  });

  it('collapsed, every item keeps its label as its accessible name', () => {
    renderAt('/', { collapsed: true });
    const nav = screen.getByRole('navigation', { name: 'Main navigation' });
    for (const name of ['Home', 'Search', 'All objects', 'Today', 'Domains & tags', 'Prompts', 'Snippets', 'Templates', 'Trash', 'Settings']) {
      expect(within(nav).getByRole('link', { name })).toBeInTheDocument();
    }
    expect(within(nav).getByRole('heading', { name: 'Library' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Capture' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ana Kwarteng/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('the collapse toggle reports its state and calls back', () => {
    const { onToggleCollapsed } = renderAt();
    const toggle = screen.getByRole('button', { name: 'Collapse sidebar' });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(toggle);
    expect(onToggleCollapsed).toHaveBeenCalledTimes(1);
  });

  it('Capture opens the capture dialog in place and advertises its shortcut', () => {
    capture.openCapture.mockClear();
    renderAt('/today');
    const button = screen.getByRole('button', { name: 'Capture' });
    expect(button).toHaveAttribute('aria-keyshortcuts', expect.stringMatching(/^(Control|Meta)\+Shift\+Q$/));
    fireEvent.click(button);
    expect(capture.openCapture).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('where')).toHaveTextContent('/today');
  });

  it('the user menu has Profile, the three themes, Keyboard shortcuts and Sign out', () => {
    const { onOpenShortcuts } = renderAt();
    const trigger = screen.getByRole('button', { name: /Ana Kwarteng/ });
    fireEvent.click(trigger);
    const menu = screen.getByRole('menu');
    expect(within(menu).getAllByRole('menuitem').map((m) => m.textContent)).toEqual([
      'Profile', 'Light theme', 'Dark theme (current)', 'System theme', 'Keyboard shortcuts', 'Sign out',
    ]);
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Light theme' }));
    expect(theme.setTheme).toHaveBeenCalledWith('light');

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Keyboard shortcuts' }));
    expect(onOpenShortcuts).toHaveBeenCalledTimes(1);

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }));
    expect(auth.logout).toHaveBeenCalledTimes(1);

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Profile' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/settings/profile');
  });
});
