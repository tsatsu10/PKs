import { memo } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Clock, Pin } from 'lucide-react';
import { formatObjectTypeLabel } from '../../../constants';
import TypeMark from '../../../components/TypeMark';
import Badge from '../../../components/ui/Badge';
import { useRowVisibility } from '../hooks/useRowVisibility';
import { usePrefetchObject } from '../../../data/usePrefetchObject';
import { formatRelativeTime } from '../../../lib/relativeTime';
import { dueState, formatDueLabel } from '../lib/objectDates';
import './DashboardObjectCard.css';

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** One of four token gradients for a card without a cover, fixed per object. */
function coverTone(id) {
  let sum = 0;
  for (let i = 0; i < id.length; i += 1) sum += id.charCodeAt(i);
  return sum % 4;
}

/**
 * A Gallery card (board 42, M29): cover image or gradient, type and status, a two-line title, updated
 * time and due state. Memoised: give it only stable props. Only the title is a link; it stretches over the
 * card, and the checkbox sits above it (A7).
 */
function DashboardObjectCard({
  obj,
  to,
  selected,
  onToggleSelect,
  selectionMode = false,
  compact = false,
  objectIndex = 0,
  setSize,
  posInSet,
}) {
  const typeLabel = formatObjectTypeLabel(obj.type);
  const due = obj.due_at ? dueState(obj.due_at) : null;
  // Active is the default and goes unmarked; Draft and Archived get a badge, as on the old card.
  const status = obj.status && obj.status !== 'active' ? obj.status : null;
  const rowRef = useRowVisibility(obj.id);
  const prefetch = usePrefetchObject();

  return (
    <article
      ref={rowRef}
      role={posInSet ? 'listitem' : undefined}
      aria-setsize={posInSet ? setSize : undefined}
      aria-posinset={posInSet}
      className={`object-card-wrapper${compact ? ' object-card-wrapper--compact' : ''}`}
    >
      <div className={`object-card${selected ? ' object-card--selected' : ''}`} data-object-index={objectIndex}>
        <span
          className="object-card-cover"
          data-tone={obj.cover_url ? undefined : coverTone(obj.id)}
          style={obj.cover_url ? { backgroundImage: `url(${obj.cover_url})` } : undefined}
          aria-hidden="true"
        />
        <label className={`object-card-checkbox${selectionMode ? ' is-visible' : ''}`}>
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onToggleSelect(obj.id)}
            aria-label={`Select ${obj.title}`}
          />
        </label>
        <div className="object-card-body">
          <span className="object-card-type">
            <TypeMark type={obj.type} size={24} />
            <span className="object-card-type-label">{typeLabel}</span>
            {status && <Badge tone={status === 'draft' ? 'warning' : 'neutral'}>{cap(status)}</Badge>}
          </span>
          <h3 className="object-card-title">
            {obj.is_pinned && <Pin size={14} role="img" aria-label="Pinned" className="object-card-pin" />}
            <Link to={to} className="object-card-link" {...prefetch(obj.id)}>{obj.title}</Link>
          </h3>
          <footer className="object-card-footer">
            <time dateTime={obj.updated_at}>{formatRelativeTime(obj.updated_at)}</time>
            {due && (
              <span className="object-card-due">
                {due === 'overdue' && <Badge tone="danger" icon={AlertCircle}>Overdue</Badge>}
                {due === 'soon' && <Badge tone="warning" icon={Clock}>Due soon</Badge>}
                <span>Due {formatDueLabel(obj.due_at)}</span>
              </span>
            )}
          </footer>
        </div>
      </div>
    </article>
  );
}

export default memo(DashboardObjectCard);
