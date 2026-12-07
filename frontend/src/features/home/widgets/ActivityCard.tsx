import { Link } from 'react-router-dom';
import Card from '../../../components/ui/Card';
import Chip from '../../../components/ui/Chip';
import { useDashboardActivity } from '../../../data/dashboard';
import { formatRelativeTime } from '../../../lib/relativeTime';
import CardQuery, { type CardQueryState } from './CardQuery';

type TrendingTag = { id: string; name: string };
type RecentLink = { id: string; from_object_id: string; from_title?: string | null; to_title?: string | null; created_at: string };
type Activity = { trendingTags: TrendingTag[]; recentLinks: RecentLink[] };

/** Recent activity: new links between objects, and the tags used most this week. */
export default function ActivityCard({ enabled }: { enabled: boolean }) {
  const q = useDashboardActivity(enabled) as unknown as CardQueryState<Activity>;
  return (
    <Card as="section" title="Recent activity" titleLevel={2}>
      <CardQuery query={q} what="recent activity">
        {({ trendingTags, recentLinks }) => (
          <>
            {recentLinks.length ? (
              <ul className="home-list">
                {recentLinks.map((l) => (
                  <li key={l.id} className="home-activity-row">
                    <Link to={`/objects/${l.from_object_id}`}>{`Linked ${l.from_title || 'Untitled'} → ${l.to_title || 'Untitled'}`}</Link>
                    <span className="home-meta">{formatRelativeTime(l.created_at)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="home-muted">No new links lately.</p>
            )}
            {trendingTags.length > 0 && (
              <div className="home-tags" role="group" aria-label="Trending tags">
                {trendingTags.map((t) => (
                  <Chip key={t.id} href={`/objects?tag=${encodeURIComponent(t.id)}`}>{t.name}</Chip>
                ))}
              </div>
            )}
          </>
        )}
      </CardQuery>
    </Card>
  );
}
