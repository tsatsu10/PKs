import { useId } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ChevronRight, type LucideIcon } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useIsMobile } from '../../breakpoints';
import Avatar from '../../components/ui/Avatar';
import Page from '../../components/ui/Page';
import { NAV_ITEMS } from '../../constants/navigation';
import { accountName } from '../../lib/accountName';
import { NAV_ICONS } from '../../constants/icons';
import { SETTINGS_SECTIONS, SETTINGS_SECTION_ICONS } from './routeMeta';
import './YouHub.css';

type Row = { to: string; label: string; icon: LucideIcon };

/** The sidebar's Library group, minus Settings (it has its own group below). */
const LIBRARY: Row[] = NAV_ITEMS.filter((i) => i.group === 'library' && i.id !== 'settings')
  .map((i) => ({ to: i.to, label: i.label, icon: NAV_ICONS[i.icon] }));
/** The settings sections, minus Domains & tags (it is in Library). */
const SETTINGS: Row[] = Object.entries(SETTINGS_SECTIONS).filter(([slug]) => slug !== 'domains-tags')
  .map(([slug, label]) => ({ to: `/settings/${slug}`, label, icon: NAV_ICONS[SETTINGS_SECTION_ICONS[slug]] }));

function Group({ title, rows }: { title: string; rows: Row[] }) {
  const id = useId();
  return (
    <section className="you-group" aria-labelledby={id}>
      <h2 id={id} className="you-group-title">{title}</h2>
      <ul className="you-rows">
        {rows.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <Link to={to} className="you-row">
              <span className="you-row-icon" aria-hidden="true"><Icon size={18} /></span>
              {label}
              <ChevronRight size={18} aria-hidden="true" className="you-row-chevron" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * You (M11): the account, library and settings hub at ≤ 768 px, opened from the Home avatar. It
 * stands in for the desktop sidebar's Library group and account menu. Desktop has those, so /you
 * goes to Profile there.
 */
export default function YouHub() {
  const isMobile = useIsMobile();
  const { user, logout } = useAuth() as { user: { email?: string; displayName?: string } | null; logout: () => void };
  if (!isMobile) return <Navigate replace to="/settings/profile" />;
  const email = user?.email ?? '';
  const name = accountName(user);
  return (
    <Page title="You" titleHidden width="narrow" className="you">
      <div className="you-profile">
        <Avatar name={name} email={email} size={64} />
        <div className="you-profile-text">
          <p className="you-name" title={name}>{name}</p>
          <p className="you-email" title={email}>{email}</p>
        </div>
      </div>
      <Group title="Library" rows={LIBRARY} />
      <Group title="Settings" rows={SETTINGS} />
      <button type="button" className="you-row you-signout" onClick={() => logout()}>Sign out</button>
    </Page>
  );
}
