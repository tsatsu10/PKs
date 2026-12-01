import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import Tooltip from './Tooltip';

// jsdom guesses :focus-visible from earlier events, so each test says what kind of focus it gives.
let focusVisible = true;
beforeEach(() => {
  focusVisible = true;
  const matches = Element.prototype.matches;
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, s: string) {
    return s === ':focus-visible' ? focusVisible && this === document.activeElement : matches.call(this, s);
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Tooltip', () => {
  it('shows on keyboard focus, describes the child, and hides on Escape', () => {
    render(<Tooltip label="Save"><button type="button">Go</button></Tooltip>);
    const btn = screen.getByRole('button', { name: 'Go' });
    expect(screen.queryByRole('tooltip')).toBeNull();
    act(() => btn.focus());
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

  it('does not show on focus that is not focus-visible', () => {
    render(<Tooltip label="Save"><button type="button">Go</button></Tooltip>);
    const btn = screen.getByRole('button');
    focusVisible = false;
    act(() => btn.focus());
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('hides on pointerdown, and a click or tap focus does not show it', () => {
    vi.useFakeTimers();
    render(<Tooltip label="Save"><button type="button">Go</button></Tooltip>);
    const btn = screen.getByRole('button');
    fireEvent.mouseEnter(btn.parentElement as HTMLElement);
    act(() => vi.advanceTimersByTime(600));
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    fireEvent.pointerDown(btn);
    expect(screen.queryByRole('tooltip')).toBeNull();
    act(() => btn.focus());
    expect(screen.queryByRole('tooltip')).toBeNull();
    // Keyboard focus later still shows it.
    act(() => btn.blur());
    act(() => btn.focus());
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
  });

  it('stays hidden while the child has aria-expanded="true"', () => {
    const { rerender } = render(<Tooltip label="More"><button type="button" aria-expanded={false}>Go</button></Tooltip>);
    const btn = screen.getByRole('button');
    act(() => btn.focus());
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    rerender(<Tooltip label="More"><button type="button" aria-expanded>Go</button></Tooltip>);
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(btn).not.toHaveAttribute('aria-describedby');
  });

  it('does not show when focus returns while the child is still expanded (Escape from a popover)', () => {
    render(<Tooltip label="More"><button type="button" aria-expanded>Go</button></Tooltip>);
    const btn = screen.getByRole('button');
    act(() => btn.focus());
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('does not describe the child with its own name', () => {
    render(<Tooltip label="Close"><button type="button" aria-label="Close">x</button></Tooltip>);
    const btn = screen.getByRole('button', { name: 'Close' });
    act(() => btn.focus());
    expect(screen.getByRole('tooltip')).toHaveTextContent('Close');
    expect(btn).not.toHaveAttribute('aria-describedby');
  });

  it('still describes the child when there is a shortcut', () => {
    render(<Tooltip label="Close" shortcut={['Esc']}><button type="button" aria-label="Close">x</button></Tooltip>);
    const btn = screen.getByRole('button', { name: 'Close' });
    act(() => btn.focus());
    expect(btn).toHaveAttribute('aria-describedby', screen.getByRole('tooltip').id);
  });
});
