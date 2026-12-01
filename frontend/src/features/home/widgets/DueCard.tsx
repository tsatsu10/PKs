import { Link } from 'react-router-dom';
import Badge from '../../../components/ui/Badge';
import Card from '../../../components/ui/Card';
import type { DueSoonRow } from '../../../data/dueSoon';
import { dueStatus } from '../../../lib/homeDates';
import CardQuery, { type CardQueryState } from './CardQuery';

/** Due: overdue and upcoming objects, soonest first. */
export default function DueCard({ query, now, tz }: { query: CardQueryState<DueSoonRow[]>; now: Date; tz: string }) {
  return (
    <Card as="section" title="Due" titleLevel={2}>
      <CardQuery query={query} what="due objects">
        {(rows) => (rows.length ? (
          <ul className="home-list">
            {rows.map((o) => {
              const s = dueStatus(o.due_at, now, tz);
              return (
                <li key={o.id} className="home-due-row">
                  <Badge tone={s.tone}>{s.label}</Badge>
                  <Link to={`/objects/${o.id}`} className="home-due-title">{o.title || 'Untitled'}</Link>
                  <span className="home-meta">{s.when}</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="home-muted">Nothing due this week.</p>
        ))}
      </CardQuery>
    </Card>
  );
}
