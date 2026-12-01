import './ProgressBar.css';

export interface ProgressBarProps {
  label: string;
  /** 0 to 100. Omit for an indeterminate bar. */
  value?: number;
  valueText?: string;
}

export default function ProgressBar({ label, value, valueText }: ProgressBarProps) {
  const determinate = value !== undefined;
  const pct = determinate ? Math.min(100, Math.max(0, value)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={determinate ? pct : undefined}
      aria-valuetext={valueText}
      className={`ui-progress${determinate ? '' : ' ui-progress--indeterminate'}`}
    >
      <div className="ui-progress-fill" style={determinate ? { width: `${pct}%` } : undefined} />
    </div>
  );
}
