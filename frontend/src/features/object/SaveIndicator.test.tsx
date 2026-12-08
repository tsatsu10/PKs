import { describe, it, expect, afterEach, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import SaveIndicator from './SaveIndicator';
import type { SaveState } from './save/saveQueue';

// Board 38's copy is final.
const cases: Array<[SaveState, string]> = [
  // Nothing waiting to be sent: the server has everything.
  [{ status: 'idle', message: null }, '✓ Saved'],
  [{ status: 'pending', message: null }, 'Saving…'],
  [{ status: 'saving', message: null }, 'Saving…'],
  [{ status: 'saved', message: null }, '✓ Saved'],
  [{ status: 'retrying', message: null }, 'Not saved: retrying'],
  [{ status: 'offline', message: null }, 'Offline: saved on this device'],
  [{ status: 'blocked', message: 'This object was deleted' }, 'Not saved: This object was deleted'],
  [{ status: 'conflict', message: null }, ''],
];

describe('SaveIndicator', () => {
  it.each(cases)('%o shows "%s"', (state, text) => {
    render(<SaveIndicator state={state} />);
    const region = screen.getByRole('status');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region.textContent).toBe(text);
  });

  it('offline is a warning, not a problem: its look does not depend on rule order', () => {
    render(<SaveIndicator state={{ status: 'offline', message: null }} />);
    const region = screen.getByRole('status');
    expect(region).toHaveClass('save-indicator--offline');
    expect(region).not.toHaveClass('save-indicator--problem');
  });

  it('says nothing until the save queue is ready: a restored local copy may still hold unsent edits', () => {
    const { rerender } = render(<SaveIndicator state={{ status: 'idle', message: null }} ready={false} />);
    // The live region stays mounted, empty, so what it says next is announced.
    const region = screen.getByRole('status');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region.textContent).toBe('');
    rerender(<SaveIndicator state={{ status: 'pending', message: null }} ready />);
    expect(screen.getByRole('status')).toBe(region);
    expect(region.textContent).toBe('Saving…');
  });

  it('a viewer sees "View only", whatever the queue says', () => {
    // A viewer has no save queue, so it is never ready.
    render(<SaveIndicator state={{ status: 'idle', message: null }} readOnly ready={false} />);
    expect(screen.getByRole('status').textContent).toBe('View only');
  });
});

describe('SaveIndicator while retrying', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('counts down to the next attempt each second', () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    vi.setSystemTime(new Date('2026-10-16T12:00:00Z'));
    const retryAt = Date.now() + 5000;
    render(<SaveIndicator state={{ status: 'retrying', message: null, retryAt }} />);
    const region = screen.getByRole('status');
    expect(region.textContent).toBe('Not saved: retrying (in 5 s)');
    act(() => { vi.advanceTimersByTime(1000); });
    expect(region.textContent).toBe('Not saved: retrying (in 4 s)');
    act(() => { vi.advanceTimersByTime(4000); });
    // The attempt is due: no "in 0 s".
    expect(region.textContent).toBe('Not saved: retrying');
  });

  it('the countdown is not announced every second: the live region keeps its words', () => {
    render(<SaveIndicator state={{ status: 'retrying', message: null, retryAt: Date.now() + 5000 }} />);
    const countdown = screen.getByText(/in \d+ s/);
    expect(countdown).toHaveAttribute('aria-hidden', 'true');
  });
});

const createCases: Array<[SaveState['status'], 'pending' | 'failed', string, boolean]> = [
  ['pending', 'pending', 'Creating…', false],
  ['saving', 'pending', 'Creating…', false],
  ['pending', 'failed', 'Not saved: not created yet', true],
  ['saving', 'failed', 'Not saved: not created yet', true],
  // Nothing typed: the failed-create bar speaks for itself, and nothing is saved yet either.
  ['idle', 'pending', '', false],
  ['idle', 'failed', '', false],
  // The connection is the more specific reason; offline has its own (warning) look, not the problem one.
  ['offline', 'pending', 'Offline: saved on this device', false],
];

describe('SaveIndicator while the object is being created', () => {
  it.each(createCases)('%s with create %s shows "%s"', (status, create, text, problem) => {
    render(<SaveIndicator state={{ status, message: null }} create={create} />);
    const region = screen.getByRole('status');
    expect(region.textContent).toBe(text);
    expect(region.classList.contains('save-indicator--problem')).toBe(problem);
  });
});
