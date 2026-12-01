import { useRef, type KeyboardEvent } from 'react';
import './SegmentedControl.css';

export interface SegmentedOption {
  value: string;
  label: string;
  count?: number;
}

export interface SegmentedControlProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: SegmentedOption[];
  size?: 'md' | 'sm';
}

/** A single-choice toggle row. One tab stop; arrow keys select. */
export default function SegmentedControl({ label, value, onChange, options, size = 'md' }: SegmentedControlProps) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const n = options.length;
  const onKeyDown = (e: KeyboardEvent, index: number) => {
    let next: number;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (index + 1) % n;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (index - 1 + n) % n;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = n - 1;
    else return;
    e.preventDefault();
    onChange(options[next].value);
    refs.current[next]?.focus();
  };
  const hasSelection = options.some((o) => o.value === value);
  return (
    <div role="radiogroup" aria-label={label} className={`ui-segmented ui-segmented--${size}`}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            ref={(el) => { refs.current[i] = el; }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on || (!hasSelection && i === 0) ? 0 : -1}
            className="ui-segmented-option"
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
          >
            {o.label}
            {o.count !== undefined && <span>{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
