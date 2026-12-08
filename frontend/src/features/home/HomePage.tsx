import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useIsMobile } from '../../breakpoints';
import Avatar from '../../components/ui/Avatar';
import Page from '../../components/ui/Page';
import { SkeletonList } from '../../components/Skeleton';
import { useDashboardStats, useResumeObject } from '../../data/dashboard';
import { useDueSoon, useDueTodayCount } from '../../data/dueSoon';
import { browserTimeZone } from '../../lib/timezone';
import { accountName } from '../../lib/accountName';
import { dayKey, greetingFor, hourIn, longDate, shortDate } from '../../lib/homeDates';
import ActivityCard from './widgets/ActivityCard';
import type { CardQueryState } from './widgets/CardQuery';
import ContinueCard from './widgets/ContinueCard';
import DueCard from './widgets/DueCard';
import FirstRun from './widgets/FirstRun';
import GettingStarted from './widgets/GettingStarted';
import RecentList from './widgets/RecentList';
import RevisitCard from './widgets/RevisitCard';
import TodayCard from './widgets/TodayCard';
import type { DueSoonRow } from '../../data/dueSoon';
import './HomePage.css';

type HomeUser = { id: string; email?: string; displayName?: string | null; timezone?: string | null };

/**
 * Home (boards 02 and 11, M02 and M15): a greeting, Getting started, Today / Continue / Revisit,
 * Recent, Due and Recent activity. With no objects yet, the first-run hero instead.
 */
export default function HomePage() {
  const { user } = useAuth() as { user: HomeUser | null };
  const userId = user?.id ?? null;
  const tz = user?.timezone || browserTimeZone();
  const now = new Date();
  const today = dayKey(now, tz);
  const firstName = (user?.displayName ?? '').trim().split(/\s+/)[0];
  // At ≤ 768 px there is no sidebar: the avatar opens the You hub (M02).
  const you = useIsMobile() ? (
    <Link to="/you" className="home-you">
      <span className="ui-visually-hidden">You</span>
      <Avatar name={accountName(user)} email={user?.email} size={40} />
    </Link>
  ) : null;

  const stats = useDashboardStats(!!userId);
  const resume = useResumeObject(userId) as unknown as CardQueryState<{ id: string; title: string } | null>;
  const due = useDueSoon(userId) as unknown as CardQueryState<DueSoonRow[]>;
  const dueToday = useDueTodayCount(userId, tz);
  const firstRun = (stats.data as { total?: number } | undefined)?.total === 0;
  // Until the count is known, Home can't tell first run from the normal layout: a placeholder
  // instead of one flashing into the other. Offline with nothing cached falls through to the cards.
  const statsLoading = stats.data === undefined && stats.isPending && stats.fetchStatus === 'fetching';

  if (statsLoading) {
    return (
      <Page title="Home" titleHidden width="wide" className="home">
        <div role="status" aria-label="Loading Home">
          <SkeletonList lines={4} />
        </div>
      </Page>
    );
  }

  if (firstRun) {
    return (
      <Page title={firstName ? `Welcome to PKS, ${firstName}` : 'Welcome to PKS'} width="wide" className="home" actions={you}>
        <p className="home-subline">Three steps to get started.</p>
        <FirstRun />
      </Page>
    );
  }

  const greeting = greetingFor(hourIn(now, tz));

  return (
    <Page
      title={firstName ? `${greeting}, ${firstName}` : greeting}
      width="wide"
      className="home"
      actions={<>{you}<GettingStarted variant="compact" /></>}
    >
      <p className="home-subline">{`${longDate(now, tz)}${dueToday.data === undefined ? '' : ` · ${dueToday.data} due today`}`}</p>
      <div className="home-widgets">
        <TodayCard userId={userId} today={today} dateLabel={shortDate(now, tz)} />
        <ContinueCard query={resume} />
        <RevisitCard userId={userId} resumeId={resume.data?.id ?? null} />
      </div>
      <div className="home-columns">
        <RecentList userId={userId} />
        <div className="home-rail">
          <DueCard query={due} now={now} tz={tz} />
          <ActivityCard enabled={!!userId} />
        </div>
      </div>
    </Page>
  );
}
