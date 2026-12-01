import { CircleHelp, Search } from 'lucide-react';
import Breadcrumbs from '../../components/Breadcrumbs';
import NotificationCenter from '../../components/NotificationCenter';
import IconButton from '../../components/ui/IconButton';
import Kbd from '../../components/ui/Kbd';
import { ariaKeyshortcuts } from '../../lib/keyboardMap';
import { useRouteMeta } from './routeMeta';

export interface TopBarProps {
  onOpenPalette: () => void;
  onOpenShortcuts: () => void;
}

const PALETTE_KEYS = ['mod', 'K'];

/** Desktop top bar: the route's crumbs, the palette trigger, notifications and help. Hidden at ≤ 768 px. */
export default function TopBar({ onOpenPalette, onOpenShortcuts }: TopBarProps) {
  const { crumbs } = useRouteMeta();
  return (
    <header className="app-topbar">
      <div className="app-topbar-crumbs">
        <Breadcrumbs items={crumbs} separator="/" />
      </div>
      <button type="button" className="app-topbar-search" onClick={onOpenPalette} aria-keyshortcuts={ariaKeyshortcuts(PALETTE_KEYS)}>
        <Search size={16} aria-hidden="true" />
        <span className="app-topbar-search-label">Search or run a command…</span>
        {/* The shortcut is in aria-keyshortcuts; read aloud, the glyphs would join the name. */}
        <span aria-hidden="true"><Kbd keys={PALETTE_KEYS} /></span>
      </button>
      <NotificationCenter />
      <IconButton label="Keyboard shortcuts" icon={CircleHelp} variant="secondary" onClick={onOpenShortcuts} />
    </header>
  );
}
