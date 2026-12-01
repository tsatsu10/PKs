import { Link } from 'react-router-dom';
import TypeMark from '../../../../components/TypeMark';
import { formatObjectTypeLabel } from '../../../../constants';
import { formatRelativeTime } from '../../lib/relativeTime';
import Kbd from '../../../../components/ui/Kbd';
import { ariaKeyshortcuts } from '../../../../lib/keyboardMap';
import './Trailhead.css';

const KIND_LABEL = {
  resume: 'Resume',
  pending: 'Pending',
  spark: 'Spark',
};

/**
 * @param {{ kind: 'resume' | 'pending' | 'spark', object: object, shortcutDigit?: string, to: string }} props
 */
export default function Trailhead({ kind, object, shortcutDigit, to }) {
  if (!object) return null;

  const metaParts = [
    formatRelativeTime(object.updated_at || object.last_viewed_at),
    object.current_version != null ? `v${object.current_version}` : null,
  ].filter(Boolean);

  if (kind === 'pending' && object.due_at) {
    metaParts.unshift(`Due ${new Date(object.due_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`);
  }

  return (
    <Link
      to={to}
      className={`trailhead trailhead--${kind}`}
      // Named from its content: an aria-label must contain all the visible text (axe
      // label-content-name-mismatch), so the shortcut hint moves to aria-keyshortcuts.
      aria-keyshortcuts={shortcutDigit ? ariaKeyshortcuts(['alt', shortcutDigit]) : undefined}
    >
      <span className="trailhead-accent" aria-hidden="true" />
      <span className="trailhead-eyebrow">{KIND_LABEL[kind]}</span>
      <span className="trailhead-title-row">
        <TypeMark type={object.type} size="sm" />
        <span className="trailhead-title">{object.title}</span>
      </span>
      <span className="trailhead-meta">
        {formatObjectTypeLabel(object.type)}
        {metaParts.length > 0 && ` · ${metaParts.join(' · ')}`}
      </span>
      <span className="trailhead-cta">
        Open
        {shortcutDigit && <span aria-hidden="true"><Kbd keys={['alt', shortcutDigit]} /></span>}
      </span>
    </Link>
  );
}
