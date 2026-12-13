import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useIsMobile } from '../../breakpoints';
import { isTypingTarget } from '../../lib/keyboard';
import { CaptureProvider, useCapture } from '../capture/CaptureContext';
import SidebarPinnedViews from '../objects/SidebarPinnedViews';
import { CrumbProvider } from './CrumbContext';
import MobileCaptureBar from './MobileCaptureBar';
import { MobileBarsProvider, useCaptureReplaced } from './MobileBarsContext';
import MobileHeader from './MobileHeader';
import MobileTabBar from './MobileTabBar';
import { PaletteProvider, usePalette } from './PaletteContext';
import { useRouteMeta } from './routeMeta';
import ShortcutsModal from './ShortcutsModal';
import Sidebar from './Sidebar';
import TopBar from './TopBar';
import { useNotificationsRealtime } from './useNotificationsRealtime';
import { useHiddenForKeyboard } from './useKeyboardOpen';
import { useRootClass } from './useRootClass';
import './AppLayout.css';

const SIDEBAR_COLLAPSED_KEY = 'pks-sidebar-collapsed';

/**
 * The app frame: the sidebar and top bar on desktop; at ≤ 768 px the floating tab bar and capture
 * bar on tab roots, a back pill on pushed pages. Plus the palette, quick capture and the global shortcuts.
 */
export default function AppLayout({ children }) {
  return (
    <CrumbProvider>
      <CaptureProvider>
        <PaletteProvider>
          <MobileBarsProvider>
            <AppFrame>{children}</AppFrame>
          </MobileBarsProvider>
        </PaletteProvider>
      </CaptureProvider>
    </CrumbProvider>
  );
}

function AppFrame({ children }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  useNotificationsRealtime(user?.id ?? null);
  const palette = usePalette();
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const isMobile = useIsMobile(768);
  const { mobileChrome, mobileBack } = useRouteMeta();
  const capture = useCapture();
  // The bars get out of the way of an on-screen keyboard (and so never cover the focused field),
  // except under capture or the palette opened from them: those give focus back to them on close.
  const hidden = useHiddenForKeyboard(capture.isOpen || palette.isOpen);
  const bars = isMobile && mobileChrome === 'tabs' && !hidden;
  // A page's own bar (the bulk action bar) can take the capture bar's place.
  const captureReplaced = useCaptureReplaced();
  const captureBar = bars && !captureReplaced;
  useRootClass('pks-tabbar', bars);
  useRootClass('pks-capturebar', captureBar);

  useEffect(() => {
    function onKeyDown(e) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'n') {
        e.preventDefault();
        navigate('/objects/new');
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === 'S') {
        e.preventDefault();
        navigate('/search');
        return;
      }
      if (e.key === '?' && !isTypingTarget(document.activeElement)) {
        e.preventDefault();
        setShortcutsOpen(true);
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [navigate]);

  const [collapsed, setCollapsed] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(SIDEBAR_COLLAPSED_KEY) ?? 'false');
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, JSON.stringify(collapsed));
    } catch (_e) { void _e; }
  }, [collapsed]);

  const iconOnly = collapsed && !isMobile;
  const openShortcuts = () => setShortcutsOpen(true);

  return (
    <div className={`app-layout${iconOnly ? ' app-layout-sidebar-collapsed' : ''}`}>
      {!isMobile && (
        <aside className="app-layout-sidebar">
          <Sidebar
            collapsed={iconOnly}
            onToggleCollapsed={() => setCollapsed((c) => !c)}
            onOpenShortcuts={openShortcuts}
            pinnedViews={<SidebarPinnedViews collapsed={iconOnly} />}
          />
        </aside>
      )}
      <div className="app-layout-column">
        {!isMobile && <TopBar onOpenPalette={() => palette.open()} onOpenShortcuts={openShortcuts} />}
        <main className="app-layout-main" id="main-content" tabIndex={-1}>
          {isMobile && mobileBack && <MobileHeader back={mobileBack} />}
          {children}
        </main>
      </div>
      {bars && (
        <>
          <div className="mobile-fade" aria-hidden="true" />
          {captureBar && <MobileCaptureBar />}
          <MobileTabBar />
        </>
      )}
      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}
