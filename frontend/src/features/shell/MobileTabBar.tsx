import { Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useUnreadCount } from '../../data/notifications';
import NavItem from '../../components/ui/NavItem';
import { NAV_ITEMS } from '../../constants/navigation';
import { NAV_ICONS } from '../../constants/icons';
import { usePalette } from './PaletteContext';

const TABS = NAV_ITEMS.filter((i) => i.mobileTab).sort((a, b) => (a.mobileTab ?? 0) - (b.mobileTab ?? 0));

/**
 * The floating tab bar at ≤ 768 px (mobile-inventory §1.3): a 274 × 62 pill of four tabs, then a
 * separate Search circle that opens the command palette. Shown on tab roots (routeMeta 'tabs').
 */
export default function MobileTabBar() {
  const { user } = useAuth() as { user: { id: string } | null };
  const unread = useUnreadCount(user?.id ?? null).data;
  const palette = usePalette();
  return (
    <div className="mobile-tabbar-row">
      <nav className="mobile-tabbar" aria-label="Tabs">
        {TABS.map((item) => (
          <NavItem
            key={item.id}
            to={item.to}
            label={item.tabLabel ?? item.label}
            icon={NAV_ICONS[item.icon]}
            end={item.to === '/'}
            {...(item.id === 'notifications' ? { count: unread, countLabel: 'unread' } : {})}
          />
        ))}
      </nav>
      <button type="button" className="mobile-search" aria-label="Search or run a command" onClick={() => palette.open()}>
        <Search size={22} aria-hidden="true" />
      </button>
    </div>
  );
}
