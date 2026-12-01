import { forwardRef, useId, useState, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import './Input.css';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
  /** 'lg' is the 48 px auth field. Not `size`, which is a native input attribute. */
  inputSize?: 'md' | 'lg';
}

const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ invalid, inputSize = 'md', className, ...rest }, ref) {
  return (
    <input
      ref={ref}
      className={['ui-input', inputSize === 'lg' && 'ui-input--lg', className].filter(Boolean).join(' ')}
      aria-invalid={invalid ? true : undefined}
      {...rest}
    />
  );
});

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
  /**
   * With maxLength: show "n / max" under the field. The limit becomes soft, so pasted text that runs
   * over stays visible and an alert says by how much.
   */
  showCount?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { invalid, showCount = false, maxLength, className, onChange, 'aria-describedby': describedBy, ...rest },
  ref,
) {
  const countId = useId();
  const [typed, setTyped] = useState(() => String(rest.defaultValue ?? '').length);
  const counting = showCount && maxLength !== undefined;
  const length = rest.value !== undefined ? String(rest.value).length : typed;
  const over = counting && length > maxLength;
  const field = (
    <textarea
      ref={ref}
      className={['ui-input', 'ui-textarea', className].filter(Boolean).join(' ')}
      aria-invalid={invalid || over ? true : undefined}
      aria-describedby={counting ? [describedBy, countId].filter(Boolean).join(' ') : describedBy}
      maxLength={counting ? undefined : maxLength}
      onChange={(e) => {
        setTyped(e.target.value.length);
        onChange?.(e);
      }}
      {...rest}
    />
  );
  if (!counting) return field;
  return (
    <div className="ui-textarea-wrap">
      {field}
      {over ? (
        <p key="over" id={countId} role="alert" className="ui-textarea-count ui-textarea-count--over">
          Too long: {length} of {maxLength} characters.
        </p>
      ) : (
        <p key="count" id={countId} className="ui-textarea-count">{length} / {maxLength}</p>
      )}
    </div>
  );
});

export default Input;
