import { cloneElement, useEffect, useId, useRef, useState, type FocusEvent, type ReactElement } from 'react';
import Kbd from './Kbd';
import './Tooltip.css';

type ChildProps = {
  'aria-describedby'?: string;
  'aria-expanded'?: boolean | 'true' | 'false';
  'aria-label'?: string;
};

export interface TooltipProps {
  label: string;
  /** Key names, as for Kbd. */
  shortcut?: string[];
  children: ReactElement<ChildProps>;
}

const HOVER_DELAY_MS = 500;

/** Keyboard focus, not the focus a click or tap gives. Where `:focus-visible` is unsupported, any focus counts. */
function isFocusVisible(el: Element) {
  try {
    return el.matches(':focus-visible');
  } catch {
    return true;
  }
}

/**
 * Describes its child (it never names it). Shows after a 500 ms hover, or at once on keyboard
 * focus; a click or tap (pointerdown) hides it and doesn't show it. Escape hides it. It stays
 * hidden while the child has aria-expanded="true" (its menu or popover is open, and would sit
 * under it). Listeners sit on the wrapper, so a disabled child still shows it on hover.
 * When the label only repeats the child's aria-label, it isn't added as a description.
 */
export default function Tooltip({ label, shortcut, children }: TooltipProps) {
  const [visible, setVisible] = useState(false);
  const id = useId();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Set by a pointerdown; the focus that follows it (mouse or tap) doesn't show the tooltip.
  const pointer = useRef(false);
  const clear = () => clearTimeout(timer.current);
  useEffect(() => clear, []);
  const expanded = String(children.props['aria-expanded']) === 'true';
  const shown = visible && !expanded;
  useEffect(() => {
    if (!shown) return undefined;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setVisible(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [shown]);

  const hide = () => { clear(); setVisible(false); };
  const onFocus = (e: FocusEvent<HTMLSpanElement>) => {
    const fromPointer = pointer.current;
    pointer.current = false;
    clear();
    const target = e.target as Element;
    // A popover returning focus on Escape does it before its aria-expanded="true" is removed.
    if (fromPointer || target.getAttribute('aria-expanded') === 'true' || !isFocusVisible(target)) return;
    setVisible(true);
  };
  const describes = shortcut?.length || label !== children.props['aria-label'];
  return (
    <span
      className="ui-tooltip-wrap"
      onMouseEnter={() => { clear(); timer.current = setTimeout(() => setVisible(true), HOVER_DELAY_MS); }}
      onMouseLeave={hide}
      onPointerDown={() => { pointer.current = true; hide(); }}
      onFocus={onFocus}
      onBlur={() => { pointer.current = false; hide(); }}
    >
      {cloneElement(children, shown && describes ? { 'aria-describedby': id } : {})}
      {shown && (
        <span role="tooltip" id={id} className="ui-tooltip">
          {label}
          {shortcut && <Kbd keys={shortcut} variant="square" />}
        </span>
      )}
    </span>
  );
}
