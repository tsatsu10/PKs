import { useState } from 'react';
import { Link } from 'react-router-dom';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import { useTrailheads } from '../../../hooks/useTrailheads';
import CardQuery, { type CardQueryState } from './CardQuery';

/** Revisit: a pinned or recently updated object to look at again; Later moves on to the next one. */
export default function RevisitCard({ userId, resumeId }: { userId: string | null; resumeId: string | null }) {
  const { query, sparks } = useTrailheads({ userId, resumeId });
  const [skipped, setSkipped] = useState(0);
  const current = sparks[skipped];
  return (
    <Card as="section" title="Revisit" titleLevel={2} className="home-widget">
      <CardQuery query={query as CardQueryState<unknown>} what="objects to revisit">
        {() => (current ? (
          <>
            <p className="home-widget-title">{current.title || 'Untitled'}</p>
            <div className="home-revisit-actions">
              <Link to={`/objects/${current.id}`} className="ui-button ui-button--primary ui-button--sm">Open</Link>
              <Button size="sm" onClick={() => setSkipped((n) => n + 1)}>Later</Button>
            </div>
          </>
        ) : (
          <p className="home-muted">{skipped > 0 ? 'Nothing else to revisit.' : 'Nothing to revisit yet.'}</p>
        ))}
      </CardQuery>
    </Card>
  );
}
