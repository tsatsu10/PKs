import { Link, NavLink, useLocation } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { ariaKeyshortcuts } from '../../lib/keyboardMap';
import Kbd from './Kbd';
import './Spinner.css'; // .ui-visually-hidden
import './NavItem.css';

export interface NavItemProps {
  to: string;
  label: string;
  icon: LucideIcon;
  shortcut?: string[];
  count?: number;
  /** Spoken after the count, e.g. "unread". */
  countLabel?: string;
  /** Icon only; the label stays as the accessible name. */
  collapsed?: boolean;
  end?: boolean;
  /** Replaces prefix matching. */
  isActive?: (pathname: string) => boolean;
}

/**
 * Sidebar link: icon, label, optional shortcut hint and count pill. Named from its content, e.g.
 * "Alerts, 7 unread": an aria-label would have to contain every visible text, the Kbd and the
 * count included (WCAG 2.5.3). The Kbd is aria-hidden; the shortcut is in aria-keyshortcuts.
 */
export default function NavItem({ to, label, icon: Icon, shortcut, count, countLabel, collapsed, end, isActive }: NavItemProps) {
  const { pathname } = useLocation();
  const hasCount = typeof count === 'number' && count > 0;
  const base = `ui-nav-item${collapsed ? ' ui-nav-item--collapsed' : ''}`;
  const keyshortcuts = shortcut?.length ? ariaKeyshortcuts(shortcut) : undefined;
  const content = (
    <>
      <Icon size={20} aria-hidden="true" className="ui-nav-icon" />
      <span className={collapsed ? 'ui-visually-hidden' : 'ui-nav-label'}>{label}</span>
      {!collapsed && shortcut && <span className="ui-nav-shortcut" aria-hidden="true"><Kbd keys={shortcut} /></span>}
      {hasCount && (
        <>
          {/* The name keeps the real number; the pill caps at 99+. */}
          <span className="ui-visually-hidden">{`, ${count}${countLabel ? ` ${countLabel}` : ''}`}</span>
          <span className="ui-nav-count" aria-hidden="true">{count > 99 ? '99+' : count}</span>
        </>
      )}
    </>
  );
  if (isActive) {
    const active = isActive(pathname);
    return (
      <Link to={to} className={`${base}${active ? ' ui-nav-on' : ''}`} aria-keyshortcuts={keyshortcuts} aria-current={active ? 'page' : undefined} title={collapsed ? label : undefined}>
        {content}
      </Link>
    );
  }
  return (
    <NavLink to={to} end={end} className={({ isActive: on }) => `${base}${on ? ' ui-nav-on' : ''}`} aria-keyshortcuts={keyshortcuts} title={collapsed ? label : undefined}>
      {content}
    </NavLink>
  );
}
