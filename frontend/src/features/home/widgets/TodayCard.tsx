import { Link } from 'react-router-dom';
import Card from '../../../components/ui/Card';
import { useJournalDay } from '../../../data/journal';
import CardQuery, { type CardQueryState } from './CardQuery';

type Entry = { content?: string | null } | null;

/** The first two lines of the day's note, without list markers. */
function planLines(content: string | null | undefined): string[] {
  return (content ?? '')
    .split('\n')
    .map((l) => l.replace(/^\s*(?:[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+)/, '').trim())
    .filter(Boolean)
    .slice(0, 2);
}

/** Today: the daily note's first lines and a way in. */
export default function TodayCard({ userId, today, dateLabel }: { userId: string | null; today: string; dateLabel: string }) {
  const q = useJournalDay(userId, today) as CardQueryState<Entry>;
  return (
    <Card as="section" title="Today" titleLevel={2} className="home-widget">
      <p className="home-widget-title">{dateLabel}</p>
      <CardQuery query={q} what="today’s note">
        {(entry) => {
          const lines = planLines(entry?.content);
          return lines.length ? (
            <ul className="home-today-lines">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
          ) : (
            <p className="home-muted">Nothing planned yet</p>
          );
        }}
      </CardQuery>
      <Link to="/today" className="home-more">Open today →</Link>
    </Card>
  );
}
