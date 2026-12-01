import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import Tooltip from './Tooltip';

afterEach(() => vi.useRealTimers());

describe('Tooltip', () => {
  it('shows on focus, describes the child, and hides on Escape', () => {
    render(<Tooltip label="Save"><button type="button">Go</button></Tooltip>);
    const btn = screen.getByRole('button', { name: 'Go' });
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.focus(btn);
    const tip = screen.getByRole('tooltip');
    expect(tip).toHaveTextContent('Save');
    expect(btn).toHaveAttribute('aria-describedby', tip.id);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('waits 500 ms on hover', () => {
    vi.useFakeTimers();
    render(<Tooltip label="Save"><button type="button">Go</button></Tooltip>);
    fireEvent.mouseEnter(screen.getByRole('button').parentElement as HTMLElement);
    act(() => vi.advanceTimersByTime(499));
    expect(screen.queryByRole('tooltip')).toBeNull();
    act(() => vi.advanceTimersByTime(2));
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
  });
});
