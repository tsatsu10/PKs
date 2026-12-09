import { Fragment, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Check, ChevronLeft, ChevronRight, Keyboard, LogOut, Monitor, Moon, Plus, Sun, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import Avatar from '../../components/ui/Avatar';
import Button from '../../components/ui/Button';
import Kbd from '../../components/ui/Kbd';
import Menu, { type MenuItem } from '../../components/ui/Menu';
import NavItem from '../../components/ui/NavItem';
import { NAV_GROUPS, type NavItem as NavConfigItem } from '../../constants/navigation';
import { NAV_ICONS } from '../../constants/icons';
import { accountName } from '../../lib/accountName';
import { ariaKeyshortcuts } from '../../lib/keyboardMap';
import { useCapture } from '../capture/CaptureContext';

export interface SidebarProps {
  /** Icon only (56 px). Labels stay as accessible names. */
  collapsed?: boolean;
  onToggleCollapsed: () => void;
  onOpenShortcuts: () => void;
  /** The "Pinned views" group, between the primary items and Library (AppLayout passes SidebarPinnedViews). */
  pinnedViews?: ReactNode;
}

const CAPTURE_KEYS = ['mod', 'shift', 'Q'];

/** Settings owns /settings/*, except Domains & tags, which has its own item. */
const isSettingsActive = (p: string) => p === '/settings' || (p.startsWith('/settings/') && !p.startsWith('/settings/domains-tags'));

type ThemeChoice = 'light' | 'dark' | 'system';
const THEMES: { id: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { id: 'light', label: 'Light theme', icon: Sun },
  { id: 'dark', label: 'Dark theme', icon: Moon },
  { id: 'system', label: 'System theme', icon: Monitor },
];

function SidebarLink({ item, collapsed }: { item: NavConfigItem; collapsed: boolean }) {
  const { search } = useLocation();
  // On a pinned view (/objects?view=…) the view's own item is current, not All objects.
  const onView = new URLSearchParams(search).has('view');
  const isActive = item.id === 'settings'
    ? isSettingsActive
    : item.id === 'objects' ? (p: string) => (p === '/objects' || p.startsWith('/objects/')) && !onView : undefined;
  return (
    <li>
      <NavItem
        to={item.to}
        label={item.label}
        icon={NAV_ICONS[item.icon]}
        shortcut={item.shortcut}
        collapsed={collapsed}
        end={item.to === '/'}
        isActive={isActive}
      />
    </li>
  );
}

/**
 * The app sidebar: logo, Capture, the primary items, pinned views, the Library group, and the
 * account menu. Desktop only: at ≤ 768 px the tab bar, capture bar and You hub stand in for it.
 */
export default function Sidebar({ collapsed = false, onToggleCollapsed, onOpenShortcuts, pinnedViews }: SidebarProps) {
  const navigate = useNavigate();
  const { openCapture } = useCapture();
  const { user, logout } = useAuth() as { user: { email?: string; displayName?: string } | null; logout: () => void };
  const { theme, setTheme } = useTheme() as { theme: ThemeChoice; setTheme: (t: ThemeChoice) => void };
  const email = user?.email ?? '';
  const name = accountName(user);
  const textClass = (cls: string) => (collapsed ? 'ui-visually-hidden' : cls);

  const menuItems: MenuItem[] = [
    { id: 'profile', label: 'Profile', icon: User, onSelect: () => navigate('/settings/profile') },
    ...THEMES.map(({ id, label, icon }) => ({
      id: `theme-${id}`,
      label: theme === id ? `${label} (current)` : label,
      icon: theme === id ? Check : icon,
      onSelect: () => setTheme(id),
    })),
    { id: 'shortcuts', label: 'Keyboard shortcuts', icon: Keyboard, onSelect: onOpenShortcuts },
    { id: 'signout', label: 'Sign out', icon: LogOut, danger: true, onSelect: () => logout() },
  ];

  return (
    <div className="app-sidebar">
      <Link to="/" className="app-sidebar-brand" aria-label="PKS home">
        <img src="/pks-logo.svg" alt="" width="32" height="32" />
        {!collapsed && <span className="app-sidebar-brand-name" aria-hidden="true">PKS</span>}
      </Link>
      <Button variant="primary" className="app-sidebar-capture" onClick={openCapture} aria-keyshortcuts={ariaKeyshortcuts(CAPTURE_KEYS)}>
        <Plus size={16} aria-hidden="true" />
        <span className={textClass('app-sidebar-capture-label')}>Capture</span>
        {/* The shortcut is in aria-keyshortcuts; read aloud, the glyphs would join the name. */}
        {!collapsed && <span className="app-sidebar-capture-kbd" aria-hidden="true"><Kbd keys={CAPTURE_KEYS} /></span>}
      </Button>
      <nav className="app-sidebar-nav" aria-label="Main navigation">
        {NAV_GROUPS.map((group) => (
          <Fragment key={group.id}>
            {group.id === 'library' && pinnedViews}
            <div className="app-sidebar-group">
              {group.label && <h2 className={textClass('app-sidebar-heading')}>{group.label}</h2>}
              <ul className="app-sidebar-list">
                {group.items.map((item) => <SidebarLink key={item.id} item={item} collapsed={collapsed} />)}
              </ul>
            </div>
          </Fragment>
        ))}
      </nav>
      <div className="app-sidebar-footer">
        <Menu
          align="start"
          items={menuItems}
          trigger={(p) => (
            <button type="button" className="app-sidebar-user" {...p}>
              <Avatar name={name} email={email} size={32} />
              <span className={textClass('app-sidebar-user-text')}>
                <span className="app-sidebar-user-name" title={name}>{name}</span>
                <span className="app-sidebar-user-email" title={email}>{email}</span>
              </span>
            </button>
          )}
        />
      </div>
      <button
        type="button"
        className="app-sidebar-toggle"
        onClick={onToggleCollapsed}
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        aria-expanded={!collapsed}
      >
        {collapsed ? <ChevronRight size={16} aria-hidden="true" /> : <ChevronLeft size={16} aria-hidden="true" />}
      </button>
    </div>
  );
}
