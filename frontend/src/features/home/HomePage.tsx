import { useAuth } from '../../context/AuthContext';
import Page from '../../components/ui/Page';
import { useDashboardStats, useResumeObject } from '../../data/dashboard';
import { useDueSoon } from '../../data/dueSoon';
import { browserTimeZone } from '../../lib/timezone';
import { dayKey, daysBetween, greetingFor, hourIn, longDate, shortDate } from './homeDates';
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

type HomeUser = { id: string; displayName?: string | null; timezone?: string | null };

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

  const stats = useDashboardStats(!!userId);
  const resume = useResumeObject(userId) as unknown as CardQueryState<{ id: string; title: string } | null>;
  const due = useDueSoon(userId) as unknown as CardQueryState<DueSoonRow[]>;
  const firstRun = (stats.data as { total?: number } | undefined)?.total === 0;

  if (firstRun) {
    return (
      <Page title={firstName ? `Welcome to PKS, ${firstName}` : 'Welcome to PKS'} width="wide" className="home">
        <p className="home-subline">Three steps to get started.</p>
        <FirstRun />
      </Page>
    );
  }

  const dueToday = (due.data ?? []).filter((o) => daysBetween(today, dayKey(new Date(o.due_at), tz)) === 0).length;
  const greeting = greetingFor(hourIn(now, tz));

  return (
    <Page
      title={firstName ? `${greeting}, ${firstName}` : greeting}
      width="wide"
      className="home"
      actions={<GettingStarted variant="compact" />}
    >
      <p className="home-subline">{`${longDate(now, tz)} · ${dueToday} due today`}</p>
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
