import type { ReactNode } from 'react';
import Chip from './Chip';
import './FilterBar.css';

export interface FilterChip {
  id: string;
  label: string;
  onRemove?: () => void;
  onOpen?: () => void;
}

export interface FilterBarProps {
  label: string;
  chips: FilterChip[];
  onClearAll?: () => void;
  children?: ReactNode;
}

/** Applied filters as removable chips. Changes apply instantly; wraps on desktop, scrolls sideways on phones. */
export default function FilterBar({ label, chips, onClearAll, children }: FilterBarProps) {
  return (
    <div role="group" aria-label={label} className="ui-filter-bar">
      {chips.map((c) => (
        <Chip
          key={c.id}
          tone="selected"
          onClick={c.onOpen}
          onRemove={c.onRemove}
          removeLabel={`Remove filter ${c.label}`}
        >
          {c.label}
        </Chip>
      ))}
      {children}
      {onClearAll && chips.length > 0 && (
        <button type="button" className="ui-filter-clear" onClick={onClearAll}>Clear all</button>
      )}
    </div>
  );
}
