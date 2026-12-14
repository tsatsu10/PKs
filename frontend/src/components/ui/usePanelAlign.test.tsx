import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Popover from './Popover';
import Menu from './Menu';

/** jsdom has no layout: give the trigger and panel boxes, and make `.clip` a sideways-clipping ancestor. */
function layout(trigger: { left: number; right: number }, panelWidth: number, clip: { left: number; right: number }) {
  const box = (left: number, right: number) => ({ left, right, width: right - left, x: left, y: 0, top: 0, bottom: 20, height: 20, toJSON: () => ({}) }) as DOMRect;
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this.classList.contains('ui-popover-panel')) return box(0, panelWidth);
    if (this.classList.contains('clip')) return box(clip.left, clip.right);
    if (this.tagName === 'BUTTON' && this.getAttribute('aria-expanded') !== null) return box(trigger.left, trigger.right);
    return box(0, 0);
  });
  const real = window.getComputedStyle;
  // jsdom reports overflowX as '' rather than 'visible'.
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => new Proxy(real(el, pseudo), {
    get: (cs, prop) => (prop === 'overflowX'
      ? ((el as HTMLElement).classList?.contains('clip') ? 'auto' : 'visible')
      : Reflect.get(cs, prop, cs)),
  }));
}

function openPopover(align: 'start' | 'end') {
  render(
    <div className="clip">
      <Popover label="Options" align={align} trigger={(p) => <button type="button" {...p}>Open</button>}>
        <p>Body</p>
      </Popover>
    </div>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Open' }));
  return screen.getByRole('dialog', { name: 'Options' });
}

describe('usePanelAlign', () => {
  afterEach(() => vi.restoreAllMocks());

  it('keeps the asked-for side when the panel fits there', () => {
    layout({ left: 300, right: 340 }, 200, { left: 0, right: 1000 });
    expect(openPopover('end')).not.toHaveAttribute('data-flip');
  });

  it('opens an end panel to the right when the clipping ancestor would cut its left side', () => {
    // Side panel from 600 to 1000; the trigger sits near its left edge.
    layout({ left: 620, right: 660 }, 192, { left: 600, right: 1000 });
    expect(openPopover('end')).toHaveAttribute('data-flip');
  });

  it('opens a start panel to the left when it would run past the right edge', () => {
    layout({ left: 960, right: 1000 }, 192, { left: 0, right: 1010 });
    expect(openPopover('start')).toHaveAttribute('data-flip');
  });

  it('keeps the asked-for side when neither side fits', () => {
    layout({ left: 100, right: 140 }, 500, { left: 50, right: 300 });
    expect(openPopover('end')).not.toHaveAttribute('data-flip');
  });

  it('does the same for Menu', () => {
    layout({ left: 620, right: 660 }, 192, { left: 600, right: 1000 });
    render(
      <div className="clip">
        <Menu align="end" items={[{ id: 'trash', label: 'Move to Trash', onSelect: () => {} }]} trigger={(p) => <button type="button" {...p}>More</button>} />
      </div>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.getByRole('menu')).toHaveAttribute('data-flip');
  });
});
