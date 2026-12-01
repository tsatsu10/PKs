import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import RadioGroup from './Radio';

describe('RadioGroup', () => {
  const options = [
    { value: 'a', label: 'Alpha' },
    { value: 'b', label: 'Beta', disabled: true },
    { value: 'c', label: 'Gamma' },
  ];
  it('renders a legend and moves the selection with arrow keys, skipping disabled', () => {
    const onChange = vi.fn();
    render(<RadioGroup legend="Letter" name="l" value="a" onChange={onChange} options={options} />);
    expect(screen.getByRole('group', { name: 'Letter' })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('radio', { name: 'Alpha' }), { key: 'ArrowRight' });
    expect(onChange).toHaveBeenCalledWith('c');
  });
});
