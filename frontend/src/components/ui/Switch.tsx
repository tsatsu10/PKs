import './Switch.css';

export interface SwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  /** Shows "On" or "Off" beside the label. */
  stateLabel?: boolean;
  size?: 'md' | 'sm';
  disabled?: boolean;
}

/** On/off toggle for a setting that applies immediately. */
export default function Switch({ checked, onChange, label, stateLabel, size = 'md', disabled }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      className={`ui-switch ui-switch--${size}`}
      onClick={() => onChange(!checked)}
    >
      <span className="ui-switch-track" aria-hidden="true"><span className="ui-switch-thumb" /></span>
      <span className="ui-switch-label">{label}</span>
      {stateLabel && <span aria-hidden="true">{checked ? 'On' : 'Off'}</span>}
    </button>
  );
}
