import { AtSign, Hash, ListChecks, Share, Shapes, SquareCheck, Trash2, X } from 'lucide-react';
import IconButton from '../../../../components/ui/IconButton';
import './BulkActionRibbon.css';

/**
 * The floating bulk action bar (board 21: 520×52, bottom centre; M48: icon-over-label actions on a
 * phone). Shown while at least one object is selected.
 */
export default function BulkActionRibbon({
  count,
  onClear,
  onSelectAllPage,
  onAddTag,
  onAddDomain,
  onSetStatus,
  onChangeType,
  onExport,
  onDelete,
}) {
  if (count <= 0) return null;
  const actions = [
    onSelectAllPage && { id: 'all', label: 'All on page', icon: ListChecks, onClick: onSelectAllPage },
    { id: 'tag', label: 'Add tag', icon: Hash, onClick: onAddTag },
    { id: 'domain', label: 'Set domain', icon: AtSign, onClick: onAddDomain },
    { id: 'status', label: 'Status', icon: SquareCheck, onClick: onSetStatus },
    { id: 'type', label: 'Type', icon: Shapes, onClick: onChangeType },
    { id: 'export', label: 'Export', icon: Share, onClick: onExport },
    { id: 'trash', label: 'Move to Trash', icon: Trash2, onClick: onDelete, danger: true },
  ].filter(Boolean);

  return (
    <div className="bulk-action-ribbon" role="toolbar" aria-label={`Bulk actions for ${count} selected`}>
      <span className="bulk-action-ribbon-count">{count} selected</span>
      <div className="bulk-action-ribbon-actions">
        {actions.map(({ id, label, icon: Icon, onClick, danger }) => (
          <button
            key={id}
            type="button"
            className={`bulk-action-ribbon-action${danger ? ' bulk-action-ribbon-action--danger' : ''}`}
            onClick={onClick}
          >
            <Icon size={20} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>
      <IconButton label="Clear selection" icon={X} onClick={onClear} />
    </div>
  );
}
