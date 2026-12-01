import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { axeViolations } from '../../test/axe';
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

  it('is named "Alerts, 7 unread", and the shortcut hint is aria-keyshortcuts, not part of the name', async () => {
    const { container } = wrap(<NavItem to="/alerts" label="Alerts" icon={Bell} count={7} countLabel="unread" shortcut={['G', 'A']} />);
    const link = screen.getByRole('link', { name: 'Alerts, 7 unread' });
    expect(link).toHaveAttribute('aria-keyshortcuts', 'G+A');
    expect(container.querySelector('.ui-nav-shortcut')).toHaveAttribute('aria-hidden', 'true');
    // Named from content: no aria-label that could leave visible text (the Kbd, the count) out.
    expect(link).not.toHaveAttribute('aria-label');
    expect(await axeViolations(container, ['label-content-name-mismatch'])).toEqual([]);
  });

  it('keeps the label as the name when collapsed', () => {
    wrap(<NavItem to="/alerts" label="Alerts" icon={Bell} collapsed count={3} />);
    expect(screen.getByRole('link', { name: 'Alerts, 3' })).toBeTruthy();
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

  it('caps the visible count at 99+ and keeps the real number in the name', () => {
    const { container } = wrap(<NavItem to="/alerts" label="Alerts" icon={Bell} count={1234} countLabel="unread" />);
    expect(container.querySelector('.ui-nav-count')).toHaveTextContent('99+');
    expect(screen.getByRole('link', { name: 'Alerts, 1234 unread' })).toBeTruthy();
  });

  it('shows 99 as is', () => {
    const { container } = wrap(<NavItem to="/alerts" label="Alerts" icon={Bell} count={99} />);
    expect(container.querySelector('.ui-nav-count')).toHaveTextContent(/^99$/);
  });
});
