import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { X } from 'lucide-react';
import IconButton from './IconButton';

describe('IconButton', () => {
  it('is named by its label', () => {
    render(<IconButton label="Close" icon={X} />);
    const btn = screen.getByRole('button', { name: 'Close' });
    expect(btn.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('describes itself with a tooltip on focus, not a native title', () => {
    render(<IconButton label="Close" icon={X} />);
    const btn = screen.getByRole('button', { name: 'Close' });
    expect(btn).not.toHaveAttribute('title');
    fireEvent.focus(btn);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Close');
    expect(btn).toHaveAttribute('aria-describedby', screen.getByRole('tooltip').id);
  });
});
