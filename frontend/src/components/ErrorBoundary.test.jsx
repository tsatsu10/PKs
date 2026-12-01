import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const rep = vi.hoisted(() => ({ reportError: vi.fn(() => true) }));
vi.mock('../lib/reportError', () => rep);

import ErrorBoundary, { isChunkLoadError, chunkReloadDecision } from './ErrorBoundary';

const FLAG = 'pks-chunk-reload';
let boom = null;
function Child() {
  if (boom) throw boom;
  return <p>child ok</p>;
}
const chunkErr = () => new TypeError('Failed to fetch dynamically imported module: https://pks.app/assets/Page-abc.js');

beforeEach(() => {
  boom = null;
  sessionStorage.clear();
  rep.reportError.mockReset().mockReturnValue(true);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('ErrorBoundary', () => {
  it('a new resetKey (route) clears the error and renders the children again', () => {
    boom = new Error('kaput');
    const { rerender } = render(<ErrorBoundary resetKey="/a"><Child /></ErrorBoundary>);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    boom = null;
    rerender(<ErrorBoundary resetKey="/b"><Child /></ErrorBoundary>);
    expect(screen.getByText('child ok')).toBeInTheDocument();
  });

  it('shows the route error: the board 38 copy, Reload page and Go to Home', () => {
    const reload = vi.fn();
    boom = new Error('kaput');
    render(<ErrorBoundary reload={reload}><Child /></ErrorBoundary>);
    expect(rep.reportError).toHaveBeenCalledWith(boom);
    const alert = screen.getByRole('alert');
    expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument();
    expect(alert).toHaveTextContent('This page hit an error. Your work is saved.');
    expect(screen.getByRole('link', { name: 'Go to Home' })).toHaveAttribute('href', '/');
    fireEvent.click(screen.getByRole('button', { name: 'Reload page' }));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('a stale chunk with no recent reload reloads once and sets the flag', () => {
    const reload = vi.fn();
    vi.spyOn(Date, 'now').mockReturnValue(100_000);
    boom = chunkErr();
    render(<ErrorBoundary reload={reload}><Child /></ErrorBoundary>);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(JSON.parse(sessionStorage.getItem(FLAG))).toEqual({ at: 100_000, count: 1 });
  });

  it('a stale chunk right after a reload offers Reload instead of looping', () => {
    const reload = vi.fn();
    vi.spyOn(Date, 'now').mockReturnValue(100_000);
    sessionStorage.setItem(FLAG, JSON.stringify({ at: 98_000, count: 1 }));
    boom = chunkErr();
    render(<ErrorBoundary reload={reload}><Child /></ErrorBoundary>);
    expect(reload).not.toHaveBeenCalled();
    expect(screen.getByText('A new version of PKS is available.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect(sessionStorage.getItem(FLAG)).toBeNull();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('a reload flag older than 10 s reloads again', () => {
    const reload = vi.fn();
    vi.spyOn(Date, 'now').mockReturnValue(100_000);
    sessionStorage.setItem(FLAG, JSON.stringify({ at: 89_000, count: 1 }));
    boom = chunkErr();
    render(<ErrorBoundary reload={reload}><Child /></ErrorBoundary>);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(JSON.parse(sessionStorage.getItem(FLAG))).toEqual({ at: 100_000, count: 2 });
  });

  it('stops reloading after two automatic reloads, even when each took longer than 10 s', () => {
    const reload = vi.fn();
    vi.spyOn(Date, 'now').mockReturnValue(100_000);
    sessionStorage.setItem(FLAG, JSON.stringify({ at: 60_000, count: 2 }));
    boom = chunkErr();
    render(<ErrorBoundary reload={reload}><Child /></ErrorBoundary>);
    expect(reload).not.toHaveBeenCalled();
    expect(screen.getByText('A new version of PKS is available.')).toBeInTheDocument();
  });

  it('reads the old time-only flag as one reload', () => {
    const reload = vi.fn();
    vi.spyOn(Date, 'now').mockReturnValue(100_000);
    sessionStorage.setItem(FLAG, String(98_000));
    boom = chunkErr();
    render(<ErrorBoundary reload={reload}><Child /></ErrorBoundary>);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('chunkReloadDecision', () => {
  const MIN = 60_000;
  it('allows the first reload and counts it', () => {
    expect(chunkReloadDecision({ at: 0, count: 0 }, 5 * MIN)).toEqual({ reload: true, next: { at: 5 * MIN, count: 1 } });
  });
  it('refuses within 10 s of the last reload', () => {
    expect(chunkReloadDecision({ at: 100_000, count: 1 }, 110_000).reload).toBe(false);
  });
  it('allows a second reload after 10 s but not a third', () => {
    expect(chunkReloadDecision({ at: 100_000, count: 1 }, 110_001)).toEqual({ reload: true, next: { at: 110_001, count: 2 } });
    expect(chunkReloadDecision({ at: 100_000, count: 2 }, 100_000 + 4 * MIN).reload).toBe(false);
  });
  it('resets the count once the last reload is over 5 minutes old (a later deploy)', () => {
    expect(chunkReloadDecision({ at: 100_000, count: 2 }, 100_001 + 5 * MIN)).toEqual({ reload: true, next: { at: 100_001 + 5 * MIN, count: 1 } });
  });
});

describe('isChunkLoadError', () => {
  it('matches the browsers’ dynamic-import failures and ChunkLoadError', () => {
    expect(isChunkLoadError(chunkErr())).toBe(true);
    expect(isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(isChunkLoadError(new Error('error loading dynamically imported module'))).toBe(true);
    expect(isChunkLoadError(Object.assign(new Error('x'), { name: 'ChunkLoadError' }))).toBe(true);
    expect(isChunkLoadError(new Error('kaput'))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
  });
});
