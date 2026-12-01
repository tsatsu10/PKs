import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Bell } from 'lucide-react';
import NavItem from './NavItem';

const wrap = (ui: React.ReactElement, path = '/alerts') =>
  render(<MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>);

describe('NavItem', () => {
  it('includes the count in the accessible name', () => {
    wrap(<NavItem to="/alerts" label="Alerts" icon={Bell} count={7} countLabel="unread" />);
    expect(screen.getByRole('link', { name: /Alerts.*7 unread/ })).toBeTruthy();
  });

  it('marks the active route', () => {
    wrap(<NavItem to="/alerts" label="Alerts" icon={Bell} />);
    expect(screen.getByRole('link')).toHaveAttribute('aria-current', 'page');
  });

  it('isActive overrides prefix matching', () => {
    wrap(<NavItem to="/alerts" label="Alerts" icon={Bell} isActive={() => false} />);
    expect(screen.getByRole('link')).not.toHaveAttribute('aria-current');
  });

  it('isActive can force active on another route', () => {
    wrap(<NavItem to="/other" label="Other" icon={Bell} isActive={(p) => p === '/alerts'} />);
    expect(screen.getByRole('link', { name: 'Other' })).toHaveAttribute('aria-current', 'page');
  });
});
