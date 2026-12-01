import { useEffect, useRef } from 'react';
import './Spinner.css'; // .ui-visually-hidden
import './Checkbox.css';

export interface CheckboxProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  /** Keeps the label for assistive tech only. */
  labelHidden?: boolean;
  size?: 18 | 20;
  indeterminate?: boolean;
  disabled?: boolean;
}

/** A native checkbox, restyled. The label wraps it, so the whole row is the hit area. */
export default function Checkbox({ checked, onChange, label, labelHidden, size = 18, indeterminate, disabled }: CheckboxProps) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = !!indeterminate;
  }, [indeterminate]);
  return (
    <label className="ui-check">
      <input
        ref={ref}
        type="checkbox"
        className="ui-check-box"
        style={{ width: size, height: size }}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className={labelHidden ? 'ui-visually-hidden' : undefined}>{label}</span>
    </label>
  );
}
