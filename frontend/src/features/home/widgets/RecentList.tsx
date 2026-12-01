import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Card from '../../../components/ui/Card';
import ObjectRow, { type ObjectRowObject } from '../../../components/ui/ObjectRow';
import SegmentedControl from '../../../components/ui/SegmentedControl';
import { useObjectsPage } from '../../../data/objects';
import { emptyPayload } from '../../../data/payloads';
import CardQuery, { type CardQueryState } from './CardQuery';

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'pinned', label: 'Pinned' },
];

/** Recent: the first rows of All objects (pinned, then recently updated); Pinned narrows them. */
export default function RecentList({ userId }: { userId: string | null }) {
  const payload = useMemo(() => (userId ? emptyPayload() : null), [userId]);
  const q = useObjectsPage(payload, 0) as unknown as CardQueryState<ObjectRowObject[]>;
  const [filter, setFilter] = useState('all');
  return (
    <Card
      as="section"
      title="Recent"
      titleLevel={2}
      className="home-recent"
      actions={(
        <>
          <SegmentedControl label="Show" size="sm" value={filter} onChange={setFilter} options={FILTERS} />
          <Link to="/objects" className="home-more">See all</Link>
        </>
      )}
    >
      <CardQuery query={q} what="recent objects">
        {(rows) => {
          const shown = (filter === 'pinned' ? rows.filter((o) => o.is_pinned) : rows).slice(0, 7);
          if (!shown.length) return <p className="home-muted">{filter === 'pinned' ? 'Nothing pinned yet.' : 'Nothing here yet.'}</p>;
          return (
            <ul className="home-list">
              {shown.map((o) => <li key={o.id}><ObjectRow object={o} href={`/objects/${o.id}`} /></li>)}
            </ul>
          );
        }}
      </CardQuery>
    </Card>
  );
}
