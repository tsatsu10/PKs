import { describe, it, expect } from 'vitest';
import { createRef } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import Input, { Textarea } from './Input';
import Select from './Select';

describe('Input', () => {
  it('marks invalid', () => {
    render(<Input aria-label="Email" invalid />);
    expect(screen.getByRole('textbox', { name: 'Email' })).toHaveAttribute('aria-invalid', 'true');
  });

  it('forwards the ref', () => {
    const ref = createRef<HTMLInputElement>();
    render(<Input aria-label="Email" ref={ref} />);
    expect(ref.current).toBe(screen.getByRole('textbox'));
  });
});

describe('Select', () => {
  it('marks invalid and forwards the ref', () => {
    const ref = createRef<HTMLSelectElement>();
    render(
      <Select aria-label="Type" invalid ref={ref}>
        <option value="a">A</option>
      </Select>,
    );
    const select = screen.getByRole('combobox', { name: 'Type' });
    expect(select).toHaveAttribute('aria-invalid', 'true');
    expect(ref.current).toBe(select);
  });
});

describe('Textarea', () => {
  it('Textarea marks invalid and forwards its ref', () => {
    const ref = createRef<HTMLTextAreaElement>();
    render(<Textarea aria-label="Notes" invalid ref={ref} />);
    const box = screen.getByRole('textbox', { name: 'Notes' });
    expect(box.tagName).toBe('TEXTAREA');
    expect(box).toHaveAttribute('aria-invalid', 'true');
    expect(box).toHaveClass('ui-input');
    expect(ref.current).toBe(box);
  });

  it('counts characters against maxLength', () => {
    render(<Textarea aria-label="Notes" maxLength={500} showCount value="abc" onChange={() => {}} />);
    expect(screen.getByText('3 / 500')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Notes' })).toHaveAccessibleDescription('3 / 500');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('alerts when over the limit, and lets the text go over', () => {
    render(<Textarea aria-label="Notes" maxLength={500} showCount defaultValue="" />);
    const box = screen.getByRole('textbox', { name: 'Notes' });
    expect(screen.getByText('0 / 500')).toBeInTheDocument();
    fireEvent.change(box, { target: { value: 'x'.repeat(512) } });
    expect(screen.getByRole('alert')).toHaveTextContent('Too long: 512 of 500 characters.');
    expect(box).not.toHaveAttribute('maxlength');
    expect(box).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('Input size', () => {
  it('takes inputSize="lg" without touching the native size attribute', () => {
    render(<Input aria-label="Email" inputSize="lg" />);
    const box = screen.getByRole('textbox', { name: 'Email' });
    expect(box).toHaveClass('ui-input--lg');
    expect(box).not.toHaveAttribute('size');
  });
});
