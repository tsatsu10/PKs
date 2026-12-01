import { Link } from 'react-router-dom';
import Card from '../../../components/ui/Card';
import CardQuery, { type CardQueryState } from './CardQuery';

type Resume = { id: string; title: string } | null;

/** Continue: the object viewed last. */
export default function ContinueCard({ query }: { query: CardQueryState<Resume> }) {
  return (
    <Card as="section" title="Continue" titleLevel={2} className="home-widget">
      <CardQuery query={query} what="your last object">
        {(resume) => (resume ? (
          <>
            <p className="home-widget-title">{resume.title || 'Untitled'}</p>
            <Link to={`/objects/${resume.id}`} className="home-more">Open →</Link>
          </>
        ) : (
          <p className="home-muted">Nothing in progress.</p>
        ))}
      </CardQuery>
    </Card>
  );
}
