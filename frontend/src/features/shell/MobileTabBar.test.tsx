import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { axeWcagViolations } from '../../test/axe';

const h = vi.hoisted(() => ({ unread: 0 as number | undefined, open: vi.fn(), userId: null as string | null }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('../../data/notifications', () => ({
  useUnreadCount: (userId: string | null) => {
    h.userId = userId;
    return { data: h.unread };
  },
}));
vi.mock('./PaletteContext', () => ({ usePalette: () => ({ open: h.open, close: () => {}, isOpen: false }) }));

import MobileTabBar from './MobileTabBar';

const mount = (path = '/') => render(<MemoryRouter initialEntries={[path]}><MobileTabBar /></MemoryRouter>);
const tabs = () => within(screen.getByRole('navigation', { name: 'Tabs' })).getAllByRole('link');

beforeEach(() => {
  h.unread = 0;
  h.open.mockClear();
});
afterEach(cleanup);

describe('MobileTabBar', () => {
  it('the tabs read Home, Objects, Today, Alerts and link to their pages', () => {
    mount();
    expect(tabs().map((t) => t.textContent)).toEqual(['Home', 'Objects', 'Today', 'Alerts']);
    expect(tabs().map((t) => t.getAttribute('href'))).toEqual(['/', '/objects', '/today', '/notifications']);
  });

  it('Alerts with 7 unread is named "Alerts, 7 unread"', () => {
    h.unread = 7;
    mount();
    expect(screen.getByRole('link', { name: 'Alerts, 7 unread' })).toHaveAttribute('href', '/notifications');
    expect(h.userId).toBe('u1');
  });

  it('marks the current tab only: Home is not current on /objects', () => {
    mount('/objects');
    expect(screen.getByRole('link', { name: 'Objects' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current');
  });

  it('the Search circle opens the command palette', () => {
    mount();
    const search = screen.getByRole('button', { name: 'Search or run a command' });
    expect(within(screen.getByRole('navigation', { name: 'Tabs' })).queryByRole('button')).toBeNull();
    fireEvent.click(search);
    expect(h.open).toHaveBeenCalledTimes(1);
  });

  it('has no serious or critical axe issues', async () => {
    h.unread = 120;
    mount();
    expect(await axeWcagViolations(document.body)).toEqual([]);
  });
});
