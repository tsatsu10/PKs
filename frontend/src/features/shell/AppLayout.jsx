import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bell, Home, Menu, Plus, Search, Settings, X } from 'lucide-react';
import { useIsMobile } from '../../breakpoints';
import { isTypingTarget } from '../../lib/keyboard';
import IconButton from '../../components/ui/IconButton';
import { CaptureProvider } from '../capture/CaptureContext';
import SidebarPinnedViews from '../objects/SidebarPinnedViews';
import { CrumbProvider } from './CrumbContext';
import { PaletteProvider, usePalette } from './PaletteContext';
import ShortcutsModal from './ShortcutsModal';
import Sidebar from './Sidebar';
import TopBar from './TopBar';
import './AppLayout.css';

const SIDEBAR_COLLAPSED_KEY = 'pks-sidebar-collapsed';

const BOTTOM_TABS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/objects/new', label: 'New', icon: Plus },
  { to: '/notifications', label: 'Alerts', icon: Bell },
  { to: '/settings', label: 'Settings', icon: Settings },
];

/** The app frame: sidebar, top bar (desktop), mobile header + drawer + bottom nav, the palette, quick capture and the global shortcuts. */
export default function AppLayout({ children }) {
  return (
    <CrumbProvider>
      <CaptureProvider>
        <PaletteProvider>
          <AppFrame>{children}</AppFrame>
        </PaletteProvider>
      </CaptureProvider>
    </CrumbProvider>
  );
}

function AppFrame({ children }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { pathname } = location;
  const palette = usePalette();
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const isMobile = useIsMobile(768);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const sidebarRef = useRef(null);
  const menuBtnRef = useRef(null);
  const mobileMenuOpenedRef = useRef(false);
  const focusWasInDrawerRef = useRef(false);
  // The drawer is closing because the user navigated from it: focus the page,
  // not the menu button (and never leave focus on a now-inert drawer link).
  const focusMainOnCloseRef = useRef(false);
  const mainRef = useRef(null);

  const closeMobileMenu = () => {
    const active = document.activeElement;
    focusWasInDrawerRef.current = !!(active && sidebarRef.current?.contains(active));
    setMobileMenuOpen(false);
  };

  // A link or the Capture button in the drawer was used: close it (even when the route doesn't change).
  const onDrawerClick = (e) => {
    if (!mobileMenuOpen || !e.target.closest('a, .app-sidebar-capture')) return;
    if (mobileMenuOpenedRef.current) focusMainOnCloseRef.current = true;
    closeMobileMenu();
  };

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
      if (e.key === 'Escape' && mobileMenuOpen) {
        // The palette or shortcuts modal sits on top of the drawer: Escape is theirs. So is an
        // Escape a layer inside the drawer (a menu, a popover) already handled.
        if (palette.isOpen || shortcutsOpen || e.defaultPrevented) return;
        closeMobileMenu();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [navigate, mobileMenuOpen, palette.isOpen, shortcutsOpen]);

  const [collapsed, setCollapsed] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(SIDEBAR_COLLAPSED_KEY) ?? 'false');
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!isMobile) return;
    if (mobileMenuOpen) {
      mobileMenuOpenedRef.current = true;
      focusMainOnCloseRef.current = false;
      const focusable = sidebarRef.current?.querySelector(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      focusable?.focus();
    } else if (mobileMenuOpenedRef.current) {
      mobileMenuOpenedRef.current = false;
      if (focusMainOnCloseRef.current) {
        mainRef.current?.focus();
      } else if (focusWasInDrawerRef.current) {
        menuBtnRef.current?.focus();
      }
      focusWasInDrawerRef.current = false;
      focusMainOnCloseRef.current = false;
    }
  }, [mobileMenuOpen, isMobile]);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, JSON.stringify(collapsed));
    } catch (_e) { void _e; }
  }, [collapsed]);

  useEffect(() => {
    // Route changed with the drawer still open (e.g. Back): focus the new page once it closes.
    if (mobileMenuOpenedRef.current) focusMainOnCloseRef.current = true;
    queueMicrotask(() => setMobileMenuOpen(false));
  }, [location.pathname]);

  // The mobile drawer always shows labels, even if the desktop sidebar is collapsed.
  const iconOnly = collapsed && !isMobile;
  const openShortcuts = () => setShortcutsOpen(true);

  return (
    <div className={`app-layout${iconOnly ? ' app-layout-sidebar-collapsed' : ''}${mobileMenuOpen ? ' app-layout-sidebar-open' : ''}`}>
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- delegated: closes the drawer after a link or Capture inside it is used */}
      <aside ref={sidebarRef} className="app-layout-sidebar" inert={isMobile && !mobileMenuOpen} onClick={onDrawerClick}>
        <span className="app-layout-sidebar-close">
          <IconButton label="Close menu" icon={X} onClick={closeMobileMenu} />
        </span>
        <Sidebar
          collapsed={iconOnly}
          onToggleCollapsed={() => setCollapsed((c) => !c)}
          onOpenShortcuts={openShortcuts}
          pinnedViews={<SidebarPinnedViews collapsed={iconOnly} />}
        />
      </aside>
      <div
        className={`app-layout-backdrop ${mobileMenuOpen ? 'app-layout-backdrop-visible' : ''}`}
        aria-hidden="true"
        onClick={closeMobileMenu}
      />
      <div className="app-layout-column">
        <TopBar onOpenPalette={() => palette.open()} onOpenShortcuts={openShortcuts} />
        <main ref={mainRef} className="app-layout-main" id="main-content" tabIndex={-1}>
          <div className="app-layout-mobile-header">
            <button
              ref={menuBtnRef}
              type="button"
              className="app-layout-mobile-menu-btn"
              aria-label="Open menu"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu size={24} aria-hidden="true" />
            </button>
            <IconButton label="Search or run a command" icon={Search} onClick={() => palette.open()} />
          </div>
          {children}
        </main>
      </div>
      <nav className="app-layout-bottom-nav" aria-label="Mobile navigation">
        {BOTTOM_TABS.map(({ to, label, icon: Icon }) => {
          const active = pathname === to;
          return (
            <Link key={to} to={to} className={`app-layout-bottom-link${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined}>
              <Icon size={20} aria-hidden="true" />
              <span className="app-layout-bottom-label">{label}</span>
            </Link>
          );
        })}
      </nav>
      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}
