import { memo } from 'react';
import { Link } from 'react-router-dom';
import { Pin } from 'lucide-react';
import TypeMark from '../../../components/TypeMark';
import Badge from '../../../components/ui/Badge';
import Checkbox from '../../../components/ui/Checkbox';
import { formatObjectTypeLabel } from '../../../constants';
import { formatRelativeTime } from '../../../lib/relativeTime';
import { usePrefetchObject } from '../../../data/usePrefetchObject';
import { dueState, formatDueLabel } from '../lib/objectDates';
import './ObjectsTable.css';

const STATUS_TONE = { active: 'success', draft: 'warning' };
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');

const Row = memo(function Row({ obj, index, to, selected, onToggleSelect }) {
  const prefetch = usePrefetchObject();
  const due = obj.due_at ? dueState(obj.due_at) : null;
  return (
    <tr data-object-index={index} aria-selected={selected}>
      <td className="objects-table-check">
        <Checkbox checked={selected} onChange={() => onToggleSelect(obj.id)} label={`Select ${obj.title}`} labelHidden />
      </td>
      <td>
        <span className="objects-table-title">
          <TypeMark type={obj.type} size={24} />
          <Link to={to} className="objects-table-link" title={obj.title} {...prefetch(obj.id)}>{obj.title}</Link>
          {obj.is_pinned && <Pin size={14} role="img" aria-label="Pinned" className="objects-table-pin" />}
        </span>
      </td>
      <td>{cap(formatObjectTypeLabel(obj.type))}</td>
      <td>{obj.status && <Badge tone={STATUS_TONE[obj.status] ?? 'neutral'}>{cap(obj.status)}</Badge>}</td>
      <td className={due === 'overdue' ? 'objects-table-overdue' : undefined}>
        {obj.due_at ? <time dateTime={obj.due_at}>{formatDueLabel(obj.due_at)}</time> : '—'}
      </td>
      <td className="objects-table-muted"><time dateTime={obj.updated_at}>{formatRelativeTime(obj.updated_at)}</time></td>
    </tr>
  );
});

/**
 * The Table layout (board 21): one page of objects in a `ui-table` with 44 px rows and a checkbox
 * column. A page is 20 rows, so it is not virtualized.
 */
export default function ObjectsTable({
  listScrollRef, objects, listDensity, selectedIds, toggleSelect, onSelectAllPage, onClearSelection, runPromptSuffix,
}) {
  const allSelected = objects.length > 0 && objects.every((o) => selectedIds.has(o.id));
  const someSelected = !allSelected && objects.some((o) => selectedIds.has(o.id));
  return (
    <div id="dashboard-object-list" ref={listScrollRef} className="objects-table-wrap" tabIndex={-1}>
      <table className={`ui-table objects-table${listDensity === 'compact' ? ' objects-table--compact' : ''}`} aria-label="Knowledge objects">
        <thead>
          <tr>
            <th scope="col" className="objects-table-check">
              <Checkbox
                checked={allSelected}
                indeterminate={someSelected}
                onChange={() => (allSelected ? onClearSelection() : onSelectAllPage())}
                label="Select all on this page"
                labelHidden
              />
            </th>
            <th scope="col">Title</th>
            <th scope="col">Type</th>
            <th scope="col">Status</th>
            <th scope="col">Due</th>
            <th scope="col">Updated</th>
          </tr>
        </thead>
        <tbody>
          {objects.map((obj, i) => (
            <Row
              key={obj.id}
              obj={obj}
              index={i}
              to={`/objects/${obj.id}${runPromptSuffix}`}
              selected={selectedIds.has(obj.id)}
              onToggleSelect={toggleSelect}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
