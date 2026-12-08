import { useId, useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useDueSoon, type DueSoonRow } from '../../data/dueSoon';
import { useObjectsPage, type ObjectRow } from '../../data/objects';
import { emptyPayload } from '../../data/payloads';
import { dayKey, dayStart, nextDayKey, timeIn } from '../../lib/homeDates';
import CardQuery, { type CardQueryState } from '../../features/home/widgets/CardQuery';

function SideSection({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className="today-side-section" aria-labelledby={id}>
      <h2 id={id} className="today-side-title">{title}</h2>
      {children}
    </section>
  );
}

/** The side card: what is due today and what changed today, both in the profile timezone. */
export default function TodaySide({ userId, today, tz }: { userId: string | null; today: string; tz: string }) {
  const due = useDueSoon(userId) as unknown as CardQueryState<DueSoonRow[]>;
  // date_from_f / date_to_f filter updated_at, both ends inclusive.
  const payload = useMemo(() => ({
    ...emptyPayload(),
    date_from_f: dayStart(today, tz).toISOString(),
    date_to_f: new Date(dayStart(nextDayKey(today), tz).getTime() - 1).toISOString(),
  }), [today, tz]);
  const changed = useObjectsPage(userId ? payload : null, 0) as unknown as CardQueryState<ObjectRow[]>;

  return (
    <div className="ui-card today-side">
      <SideSection title="Due today">
        <CardQuery query={due} what="due objects">
          {(rows) => {
            const todays = rows.filter((o) => o.due_at && dayKey(new Date(o.due_at), tz) === today);
            return todays.length ? (
              <ul className="today-side-list">
                {todays.map((o) => (
                  <li key={o.id}>
                    <Link to={`/objects/${o.id}`} title={o.title}>{o.title || 'Untitled'}</Link>
                    <span className="today-side-time">{timeIn(new Date(o.due_at), tz)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="today-muted">Nothing due today.</p>;
          }}
        </CardQuery>
      </SideSection>
      <SideSection title="Changed today">
        <CardQuery query={changed} what="today’s changes">
          {(rows) => (rows.length ? (
            <ul className="today-side-list">
              {rows.map((o) => <li key={o.id}><Link to={`/objects/${o.id}`} title={String(o.title ?? '')}>{String(o.title || 'Untitled')}</Link></li>)}
            </ul>
          ) : <p className="today-muted">Nothing changed yet today.</p>)}
        </CardQuery>
      </SideSection>
    </div>
  );
}
