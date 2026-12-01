import { useRef, type KeyboardEvent } from 'react';
import './Checkbox.css';
import './Radio.css';

export interface RadioOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface RadioGroupProps {
  legend: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  options: RadioOption[];
}

function stepOf(key: string): number {
  if (key === 'ArrowRight' || key === 'ArrowDown') return 1;
  if (key === 'ArrowLeft' || key === 'ArrowUp') return -1;
  return 0;
}

/** A fieldset of native radios. Arrow keys move the selection (and focus) to the next enabled option. */
export default function RadioGroup({ legend, name, value, onChange, options }: RadioGroupProps) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const onKeyDown = (e: KeyboardEvent, index: number) => {
    const step = stepOf(e.key);
    if (!step) return;
    e.preventDefault();
    const n = options.length;
    for (let i = 1; i <= n; i += 1) {
      const next = (((index + step * i) % n) + n) % n;
      if (!options[next].disabled) {
        onChange(options[next].value);
        refs.current[next]?.focus();
        return;
      }
    }
  };
  return (
    <fieldset className="ui-radio-group">
      <legend>{legend}</legend>
      {options.map((o, i) => (
        <label key={o.value} className="ui-radio">
          <input
            ref={(el) => { refs.current[i] = el; }}
            type="radio"
            className="ui-radio-input"
            name={name}
            value={o.value}
            checked={o.value === value}
            disabled={o.disabled}
            onChange={() => onChange(o.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
          />
          <span>{o.label}</span>
        </label>
      ))}
    </fieldset>
  );
}
