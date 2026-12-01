import { CalendarDays } from 'lucide-react';
import { formatObjectTypeLabel } from '../constants';
import { DISPLAY_MARKS, getTypeMarkAbbrev, getTypeMarkHue } from '../constants/typeMarks';
import './TypeMark.css';

/** The old size names map to the library sizes. */
const SIZE_ALIASES = { sm: 24, md: 32, lg: 36 };
const ICON_SIZES = { 24: 12, 32: 14, 36: 16, 40: 18 };

/**
 * Designed type indicator: a tinted tile with the type's glyph. Sizes 24, 32, 36 and 40.
 * `type` is an object type, or one of the display-only marks `daily` and `snippet`.
 * @param {{ type?: string, size?: 24 | 32 | 36 | 40 | 'sm' | 'md' | 'lg', className?: string }} props
 */
export default function TypeMark({ type, size = 32, className = '' }) {
  const px = SIZE_ALIASES[size] ?? size;
  const display = DISPLAY_MARKS[type];
  const hue = display?.hue ?? getTypeMarkHue(type);
  const label = display?.label ?? (formatObjectTypeLabel(type) || 'Object');
  let glyph = display?.glyph ?? getTypeMarkAbbrev(type);
  if (glyph === 'calendar') glyph = <CalendarDays size={ICON_SIZES[px] ?? 14} strokeWidth={2.5} />;

  return (
    <span
      className={`type-mark type-mark--${px}${className ? ` ${className}` : ''}`}
      style={{ '--type-mark-hue': hue }}
      title={label}
      aria-label={label}
      role="img"
    >
      <span className="type-mark-glyph" aria-hidden="true">{glyph}</span>
    </span>
  );
}
