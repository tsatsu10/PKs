import { cloneElement, useEffect, useId, useRef, useState, type ReactElement } from 'react';
import Kbd from './Kbd';
import './Tooltip.css';

export interface TooltipProps {
  label: string;
  /** Key names, as for Kbd. */
  shortcut?: string[];
  children: ReactElement<{ 'aria-describedby'?: string }>;
}

const HOVER_DELAY_MS = 500;

/**
 * Describes its child (it never names it). Shows after a 500 ms hover, or at once on keyboard focus;
 * Escape hides it. Listeners sit on the wrapper, so a disabled child still shows it on hover.
 */
export default function Tooltip({ label, shortcut, children }: TooltipProps) {
  const [visible, setVisible] = useState(false);
  const id = useId();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const clear = () => clearTimeout(timer.current);
  useEffect(() => clear, []);
  useEffect(() => {
    if (!visible) return undefined;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setVisible(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [visible]);

  const hide = () => { clear(); setVisible(false); };
  return (
    <span
      className="ui-tooltip-wrap"
      onMouseEnter={() => { clear(); timer.current = setTimeout(() => setVisible(true), HOVER_DELAY_MS); }}
      onMouseLeave={hide}
      onFocus={() => { clear(); setVisible(true); }}
      onBlur={hide}
    >
      {cloneElement(children, visible ? { 'aria-describedby': id } : {})}
      {visible && (
        <span role="tooltip" id={id} className="ui-tooltip">
          {label}
          {shortcut && <Kbd keys={shortcut} variant="square" />}
        </span>
      )}
    </span>
  );
}
