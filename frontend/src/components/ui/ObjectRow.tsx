import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Link2, Pin } from 'lucide-react';
import TypeMark from '../TypeMark';
import { formatObjectTypeLabel } from '../../constants';
import './ObjectRow.css';

export interface ObjectRowObject {
  id: string;
  title: string;
  type: string;
  updated_at: string;
  is_pinned?: boolean;
  link_count?: number;
  shared?: boolean;
}

export interface ObjectRowProps {
  object: ObjectRowObject;
  /** Replaces the default "<Type> · <updated>" line. */
  meta?: string;
  selected?: boolean;
  /** Without it the row is plain content, for use inside another control (e.g. a listbox option). */
  href?: string;
  /** Replaces the plain title text, e.g. with <Highlight>. */
  titleContent?: ReactNode;
  trailing?: ReactNode;
  size?: 'md' | 'sm';
}

function relative(iso: string): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (!Number.isFinite(mins)) return '';
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** One object in a list: type mark, ellipsized title, meta line and an optional trailing slot. */
export default function ObjectRow({ object, meta, selected = false, href, titleContent, trailing, size = 'md' }: ObjectRowProps) {
  const text = meta ?? [formatObjectTypeLabel(object.type), relative(object.updated_at)].filter(Boolean).join(' · ');
  const body = (
    <>
      <TypeMark type={object.type} size={size === 'md' ? 36 : 24} />
      <span className="ui-object-row-text">
        <span className="ui-object-row-title" title={object.title}>{titleContent ?? object.title}</span>
        <span className="ui-object-row-meta">{text}</span>
      </span>
      {object.is_pinned && <Pin size={14} aria-label="Pinned" className="ui-object-row-icon" />}
      {!!object.link_count && (
        <span className="ui-object-row-links">
          <Link2 size={14} aria-hidden="true" />
          <span aria-label={`${object.link_count} links`}>{object.link_count}</span>
        </span>
      )}
    </>
  );
  return (
    <div className={`ui-object-row ui-object-row--${size}${selected ? ' ui-object-row--selected' : ''}`}>
      {href ? (
        <Link to={href} className="ui-object-row-link" aria-current={selected ? 'true' : undefined}>{body}</Link>
      ) : (
        <span className="ui-object-row-link">{body}</span>
      )}
      {trailing && <div className="ui-object-row-trailing">{trailing}</div>}
    </div>
  );
}
