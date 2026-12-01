import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SidebarPinnedViews from './SidebarPinnedViews';

const KEY = 'pks-saved-filters';
const renderAt = (path = '/') => render(<MemoryRouter initialEntries={[path]}><SidebarPinnedViews /></MemoryRouter>);

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('SidebarPinnedViews', () => {
  it('lists each saved view under "Pinned views"', () => {
    localStorage.setItem(KEY, JSON.stringify([
      { id: 'a', name: 'Reading list', filters: {} },
      { id: 'b', name: 'Projects board', filters: { typeFilter: 'note' } },
    ]));
    renderAt('/objects?view=b');
    const group = screen.getByRole('group', { name: 'Pinned views' });
    const links = within(group).getAllByRole('link');
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/objects?view=a', '/objects?view=b']);
    expect(screen.getByRole('heading', { name: 'Pinned views' })).toBeInTheDocument();
    expect(within(group).getByRole('link', { name: 'Projects board' })).toHaveAttribute('aria-current', 'page');
    expect(within(group).getByRole('link', { name: 'Reading list' })).not.toHaveAttribute('aria-current');
  });

  it('renders nothing without saved views', () => {
    const { container } = renderAt();
    expect(screen.queryByText('Pinned views')).toBeNull();
    expect(container).toBeEmptyDOMElement();
  });
});
