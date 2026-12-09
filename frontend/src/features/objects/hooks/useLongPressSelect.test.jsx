import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { useLongPressSelect } from './useLongPressSelect';

const OBJECTS = [{ id: 'o1' }, { id: 'o2' }];

function List({ selectedIds = new Set(), toggleSelect, onOpen }) {
  const handlers = useLongPressSelect({ objects: OBJECTS, selectedIds, toggleSelect });
  return (
    <div data-testid="list" {...handlers}>
      {OBJECTS.map((o, i) => (
        <div key={o.id} data-object-index={i}>
          <button type="button" onClick={() => onOpen(o.id)}>{`Open ${o.id}`}</button>
        </div>
      ))}
    </div>
  );
}

const touch = (id = 1) => ({ pointerType: 'touch', pointerId: id, clientX: 10, clientY: 10 });
let toggleSelect;
let onOpen;
beforeEach(() => {
  vi.useFakeTimers();
  toggleSelect = vi.fn();
  onOpen = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const row = (id) => screen.getByRole('button', { name: `Open ${id}` });
const wait = (ms) => act(() => { vi.advanceTimersByTime(ms); });

describe('useLongPressSelect', () => {
  it('a long press selects the row and prevents the browser link menu', () => {
    render(<List toggleSelect={toggleSelect} onOpen={onOpen} />);
    fireEvent.pointerDown(row('o1'), touch());
    // Pending: the context menu a long press brings up is prevented.
    expect(fireEvent.contextMenu(row('o1'))).toBe(false);
    wait(500);
    expect(toggleSelect).toHaveBeenCalledWith('o1');
    expect(fireEvent.contextMenu(row('o1'))).toBe(false);
  });

  it('pointercancel (the browser took over to scroll) leaves it a tap', () => {
    render(<List toggleSelect={toggleSelect} onOpen={onOpen} />);
    fireEvent.pointerDown(row('o1'), touch());
    fireEvent.pointerCancel(row('o1'), touch());
    wait(600);
    expect(toggleSelect).not.toHaveBeenCalled();
    expect(fireEvent.contextMenu(row('o1'))).toBe(true);
  });

  it('a second finger cancels the press (a pinch), and another pointer lifting does not end it', () => {
    render(<List toggleSelect={toggleSelect} onOpen={onOpen} />);
    fireEvent.pointerDown(row('o1'), touch(1));
    fireEvent.pointerDown(row('o2'), touch(2));
    wait(600);
    expect(toggleSelect).not.toHaveBeenCalled();

    fireEvent.pointerDown(row('o1'), touch(3));
    fireEvent.pointerUp(row('o2'), touch(4));
    wait(500);
    expect(toggleSelect).toHaveBeenCalledWith('o1');
  });

  it('a long press with no click after it (Android) does not swallow the next keyboard click', () => {
    render(<List toggleSelect={toggleSelect} onOpen={onOpen} />);
    fireEvent.pointerDown(row('o1'), touch());
    wait(500);
    fireEvent.pointerUp(row('o1'), touch());
    // Enter or a screen reader: a click with detail 0.
    fireEvent.click(row('o2'), { detail: 0 });
    expect(onOpen).toHaveBeenCalledWith('o2');
  });

  it('the click that ends a long press is swallowed', () => {
    render(<List toggleSelect={toggleSelect} onOpen={onOpen} />);
    fireEvent.pointerDown(row('o1'), touch());
    wait(500);
    fireEvent.pointerUp(row('o1'), touch());
    fireEvent.click(row('o1'), { detail: 1 });
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('while a press is pending the rows take no text selection (touch); never for a mouse', () => {
    render(<List toggleSelect={toggleSelect} onOpen={onOpen} />);
    const list = screen.getByTestId('list');
    fireEvent.pointerDown(row('o1'), touch());
    expect(list).toHaveClass('all-objects-pressing');
    fireEvent.pointerUp(row('o1'), touch());
    expect(list).not.toHaveClass('all-objects-pressing');
    fireEvent.pointerDown(row('o1'), { pointerType: 'mouse', pointerId: 9 });
    expect(list).not.toHaveClass('all-objects-pressing');
    // jsdom applies no CSS: check the rule, touch only, pending press and selection mode.
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'AllObjectsPage.css'), 'utf8');
    const coarse = css.slice(css.indexOf('@media (pointer: coarse)'));
    expect(coarse).toMatch(/\.all-objects-pressing \[data-object-index\],\s*\.all-objects-main--bulk \[data-object-index\]\s*\{[^}]*user-select:\s*none/);
  });

  it('unmounting mid-press clears the timer', () => {
    const { unmount } = render(<List toggleSelect={toggleSelect} onOpen={onOpen} />);
    fireEvent.pointerDown(row('o1'), touch());
    unmount();
    wait(600);
    expect(toggleSelect).not.toHaveBeenCalled();
  });
});
