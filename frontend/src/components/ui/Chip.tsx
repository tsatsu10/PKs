import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import './Chip.css';

export interface ChipProps {
  children: string;
  onRemove?: () => void;
  removeLabel?: string;
  tone?: 'neutral' | 'accent' | 'selected' | 'outline' | 'ai';
  href?: string;
  /** Makes the label a button, e.g. a filter. */
  onClick?: () => void;
  /** With onClick: a toggle, exposed as aria-pressed. */
  pressed?: boolean;
  className?: string;
}

/** A small label for a domain, tag or filter, optionally linked, clickable and removable. */
export default function Chip({ children, onRemove, removeLabel, tone = 'neutral', href, onClick, pressed, className }: ChipProps) {
  let label;
  if (onClick) {
    label = (
      <button type="button" className="ui-chip-label ui-chip-button" aria-pressed={pressed} onClick={onClick}>
        {children}
      </button>
    );
  } else if (href) {
    label = <Link to={href} className="ui-chip-label">{children}</Link>;
  } else {
    label = <span className="ui-chip-label">{children}</span>;
  }
  return (
    <span className={['ui-chip', `ui-chip--${tone}`, className].filter(Boolean).join(' ')}>
      {label}
      {onRemove && (
        <button type="button" className="ui-chip-remove" aria-label={removeLabel ?? `Remove ${children}`} onClick={onRemove}>
          <X size={14} aria-hidden="true" />
        </button>
      )}
    </span>
  );
}
