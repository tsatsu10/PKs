import { describe, it, expect } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { X } from 'lucide-react';
import IconButton from './IconButton';

describe('IconButton', () => {
  it('is named by its label', () => {
    render(<IconButton label="Close" icon={X} />);
    const btn = screen.getByRole('button', { name: 'Close' });
    expect(btn.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('shows its label as a tooltip on keyboard focus, not a native title, without repeating it as a description', () => {
    render(<IconButton label="Close" icon={X} />);
    const btn = screen.getByRole('button', { name: 'Close' });
    expect(btn).not.toHaveAttribute('title');
    act(() => btn.focus());
    expect(screen.getByRole('tooltip')).toHaveTextContent('Close');
    // "Close, Close" otherwise: the tooltip only repeats the name.
    expect(btn).not.toHaveAttribute('aria-describedby');
  });
});
