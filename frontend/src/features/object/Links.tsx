import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, X } from 'lucide-react';
import QueryError from '../../components/QueryError';
import TypeMark from '../../components/TypeMark';
import Button from '../../components/ui/Button';
import IconButton from '../../components/ui/IconButton';
import { formatObjectTypeLabel } from '../../constants';
import { PanelSection } from './SidePanel';
import type { useLinks } from './hooks/useLinks';
import type { OutgoingLink, IncomingLink, SuggestedLink } from './types';

type Props = {
  isOwner: boolean;
  /** "+ Link to…" (LinkSearch), above the cards; focus goes there when the last suggestion goes. */
  search?: ReactNode;
  /** Shows the suggested-link bar (owner only, as before). */
  canLink: boolean;
  outgoing: OutgoingLink[];
  incoming: IncomingLink[];
  suggested: SuggestedLink[];
  error: unknown;
  onRetry: () => void;
  links: Pick<ReturnType<typeof useLinks>, 'addLink' | 'removeLink'>;
  prefetch: (id: string) => object;
  /** One side only (the phone's Connections sheet): links out with the search and suggestion, or backlinks. */
  side?: LinkSide;
};

export type LinkSide = 'out' | 'in';

type Row = { id: string; to: string; title: string; type: string; relation: string };

/**
 * The Connections tab (board 03): "Links out · N" and "Backlinks · N" cards, then one suggested
 * link at a time with Add and ✕. Only the owner removes links or sees suggestions.
 */
export default function Links({ isOwner, search, canLink, outgoing, incoming, suggested, error, onRetry, links, prefetch, side }: Props) {
  const { addLink, removeLink } = links;
  // Added or dismissed this visit; added ones also leave as soon as they are links out.
  const [skipped, setSkipped] = useState<string[]>([]);
  const isOpen = (o: SuggestedLink) => !outgoing.some((l) => l.to_object_id === o.id);
  const suggestion = canLink && side !== 'in'
    ? suggested.find((o) => !skipped.includes(o.id) && isOpen(o))
    : undefined;
  const searchRef = useRef<HTMLDivElement>(null);
  /** Added or dismissed: the next suggestion takes its place (focus stays on its buttons), or focus moves to the search. */
  const skip = (id: string) => {
    setSkipped((prev) => [...prev, id]);
    if (!suggested.some((o) => o.id !== id && !skipped.includes(o.id) && isOpen(o))) searchRef.current?.querySelector('input')?.focus();
  };

  const searchSlot = search && side !== 'in' && <div ref={searchRef}>{search}</div>;
  if (error) return <>{searchSlot}<QueryError what="links" error={error} onRetry={onRetry} /></>;

  const section = (title: string, rows: Row[], outgoingSide: boolean) => (
    <PanelSection title={`${title} · ${rows.length}`}>
      {rows.length === 0 ? (
        <p className="detail-empty">None yet.</p>
      ) : (
        <ul className="object-link-cards">
          {rows.map((l) => (
            <li key={l.id} className="object-link-card">
              <TypeMark type={l.type} size={24} />
              <div className="object-link-card-text">
                <Link to={`/objects/${l.to}`} className="object-link-card-title" {...prefetch(l.to)}>{l.title}</Link>
                <span className="object-link-card-meta">{[l.type && formatObjectTypeLabel(l.type), l.relation].filter(Boolean).join(' · ')}</span>
              </div>
              {isOwner && <IconButton label={`Remove link to ${l.title}`} icon={X} iconSize={16} onClick={() => removeLink(l.id, outgoingSide)} />}
            </li>
          ))}
        </ul>
      )}
    </PanelSection>
  );

  return (
    <>
      {searchSlot}
      {side !== 'in' && section('Links out', outgoing.map((l) => ({ id: l.id, to: l.to_object_id, title: l.target?.title ?? l.to_object_id, type: l.target?.type ?? '', relation: l.relationship_type })), true)}
      {side !== 'out' && section('Backlinks', incoming.map((l) => ({ id: l.id, to: l.from_object_id, title: l.source?.title ?? l.from_object_id, type: l.source?.type ?? '', relation: l.relationship_type })), false)}
      {suggestion && (
        <div className="object-suggestion">
          <Sparkles size={16} aria-hidden="true" />
          <p className="object-suggestion-text">{`Suggested link: “${suggestion.title}”`}</p>
          <Button size="sm" variant="ghost" onClick={() => { addLink(suggestion.id); skip(suggestion.id); }}>Add</Button>
          <IconButton label="Dismiss suggestion" icon={X} iconSize={16} onClick={() => skip(suggestion.id)} />
        </div>
      )}
    </>
  );
}
