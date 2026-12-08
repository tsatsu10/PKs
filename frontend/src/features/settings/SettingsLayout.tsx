import { lazy, Suspense } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import Page from '../../components/ui/Page';
import NavItem from '../../components/ui/NavItem';
import ErrorBoundary from '../../components/ErrorBoundary';
import { SkeletonList } from '../../components/Skeleton';
import { NAV_ICONS, type NavIconKey } from '../../constants/icons';
import { useIsMobile } from '../../breakpoints';
import { SETTINGS_SECTIONS } from '../shell/routeMeta';
import './SettingsLayout.css';

const ProfileSection = lazy(() => import('./sections/ProfileSection'));
const AppearanceSection = lazy(() => import('./sections/AppearanceSection'));
const DomainsTagsSection = lazy(() => import('./sections/DomainsTagsSection'));
const AiSection = lazy(() => import('./sections/AiSection'));
const IntegrationsSection = lazy(() => import('./sections/IntegrationsSection'));
const ActivitySection = lazy(() => import('./sections/ActivitySection'));
const DataSection = lazy(() => import('./sections/DataSection'));
const ImportWizardSection = lazy(() => import('./sections/ImportWizardSection'));

const SECTION_ICONS: Record<string, NavIconKey> = {
  profile: 'profile',
  appearance: 'appearance',
  'domains-tags': 'domainsTags',
  ai: 'ai',
  integrations: 'integrations',
  activity: 'activity',
  data: 'data',
};

const PROFILE = '/settings/profile';

/** The 7 sections in order. A deeper path (/settings/data/import) keeps its section current. */
function SettingsNav() {
  return (
    <nav className="settings-nav" aria-label="Settings">
      <ul className="settings-nav-list">
        {Object.entries(SETTINGS_SECTIONS).map(([slug, label]) => (
          <li key={slug}>
            <NavItem to={`/settings/${slug}`} label={label} icon={NAV_ICONS[SECTION_ICONS[slug]]} />
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * Settings: one "Settings" h1, a 220 px sub-nav and an 872 px content column of routed
 * sections. /settings opens Profile on desktop; at ≤ 768 px it is the list of sections, and a
 * section shows alone, under a "Settings" link back to that list. Unknown sections go to Profile.
 */
export default function SettingsLayout() {
  const isMobile = useIsMobile();
  const { pathname } = useLocation();
  return (
    <Page title="Settings" width="wide" className="settings">
      <div className="settings-layout">
        {!isMobile && <SettingsNav />}
        <div className="settings-content">
          {isMobile && pathname.replace(/\/+$/, '') !== '/settings' && (
            <Link to="/settings" className="settings-back">
              <ChevronLeft size={20} aria-hidden="true" />
              Settings
            </Link>
          )}
          <ErrorBoundary resetKey={pathname}>
            <Suspense fallback={<div role="status" aria-label="Loading settings"><SkeletonList lines={4} /></div>}>
              <Routes>
                <Route index element={isMobile ? <SettingsNav /> : <Navigate replace to={PROFILE} />} />
                <Route path="profile" element={<ProfileSection />} />
                <Route path="appearance" element={<AppearanceSection />} />
                <Route path="domains-tags" element={<DomainsTagsSection />} />
                <Route path="ai" element={<AiSection />} />
                <Route path="integrations" element={<IntegrationsSection />} />
                <Route path="activity" element={<ActivitySection />} />
                <Route path="data" element={<DataSection />} />
                <Route path="data/import" element={<ImportWizardSection />} />
                <Route path="*" element={<Navigate replace to={PROFILE} />} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </div>
      </div>
    </Page>
  );
}
