import { Link, NavLink, useLocation } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import Kbd from './Kbd';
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

/** Sidebar link: icon, label, optional shortcut hint and count pill. */
export default function NavItem({ to, label, icon: Icon, shortcut, count, countLabel, collapsed, end, isActive }: NavItemProps) {
  const { pathname } = useLocation();
  const hasCount = typeof count === 'number' && count > 0;
  const name = hasCount ? `${label}, ${count}${countLabel ? ` ${countLabel}` : ''}` : label;
  const base = `ui-nav-item${collapsed ? ' ui-nav-item--collapsed' : ''}`;
  const content = (
    <>
      <Icon size={20} aria-hidden="true" className="ui-nav-icon" />
      {!collapsed && <span className="ui-nav-label">{label}</span>}
      {!collapsed && shortcut && <span className="ui-nav-shortcut"><Kbd keys={shortcut} /></span>}
      {hasCount && <span className="ui-nav-count" aria-hidden="true">{count}</span>}
    </>
  );
  if (isActive) {
    const active = isActive(pathname);
    return (
      <Link to={to} className={`${base}${active ? ' ui-nav-on' : ''}`} aria-label={name} aria-current={active ? 'page' : undefined} title={collapsed ? label : undefined}>
        {content}
      </Link>
    );
  }
  return (
    <NavLink to={to} end={end} className={({ isActive: on }) => `${base}${on ? ' ui-nav-on' : ''}`} aria-label={name} title={collapsed ? label : undefined}>
      {content}
    </NavLink>
  );
}
