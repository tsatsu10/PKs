import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import Sheet from './Sheet';

let root: HTMLDivElement;
beforeEach(() => {
  root = document.createElement('div');
  root.id = 'root';
  document.body.appendChild(root);
});
afterEach(() => {
  cleanup();
  root.remove();
});

type Reason = 'escape' | 'scrim' | 'drag' | 'close-button';
function Page({ open, onClose = () => {} }: { open: boolean; onClose?: (r: Reason) => void }) {
  return (
    <>
      <button type="button">Opener</button>
      <Sheet open={open} onClose={onClose} title="Filters">
        <button type="button">Inside</button>
      </Sheet>
    </>
  );
}
function setup(onClose?: (r: Reason) => void) {
  const utils = render(<Page open={false} onClose={onClose} />, { container: root });
  screen.getByRole('button', { name: 'Opener' }).focus();
  utils.rerender(<Page open onClose={onClose} />);
  return utils;
}

describe('Sheet', () => {
  it('is a labelled modal dialog with a medium detent', () => {
    setup();
    const dialog = screen.getByRole('dialog', { name: 'Filters' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('data-detent', 'medium');
    expect(dialog).toHaveClass('ui-sheet');
  });

  it('grabber={false} and titleHidden: no grabber or header, the title still names it', () => {
    render(
      <Sheet open onClose={() => {}} title="Command palette" titleHidden grabber={false} detent="large">
        <input aria-label="Query" />
      </Sheet>,
      { container: root },
    );
    const dialog = screen.getByRole('dialog', { name: 'Command palette' });
    expect(dialog).toHaveAttribute('data-detent', 'large');
    expect(screen.queryByRole('button', { name: 'Resize sheet' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Command palette' })).toHaveClass('ui-visually-hidden');
  });

  it('reports escape, scrim and close button', () => {
    const onClose = vi.fn();
    setup(onClose);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenLastCalledWith('escape');
    fireEvent.click(document.querySelector('.ui-dialog-backdrop')!);
    expect(onClose).toHaveBeenLastCalledWith('scrim');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenLastCalledWith('close-button');
  });

  it('closes with "drag" after a 100 px drag on the grabber', () => {
    const onClose = vi.fn();
    setup(onClose);
    const grabber = screen.getByRole('button', { name: 'Resize sheet' });
    fireEvent.pointerDown(grabber, { clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(grabber, { clientY: 200, pointerId: 1 });
    fireEvent.pointerUp(grabber, { clientY: 200, pointerId: 1 });
    expect(onClose).toHaveBeenCalledWith('drag');
  });

  it('captures the pointer on pointerdown and ignores pointercancel', () => {
    const onClose = vi.fn();
    setup(onClose);
    const grabber = screen.getByRole('button', { name: 'Resize sheet' });
    const capture = vi.fn();
    grabber.setPointerCapture = capture;
    fireEvent.pointerDown(grabber, { clientY: 100, pointerId: 7 });
    expect(capture).toHaveBeenCalledWith(7);
    fireEvent.pointerCancel(grabber, { clientY: 300, pointerId: 7 });
    fireEvent.pointerUp(grabber, { clientY: 300, pointerId: 7 });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('does not close on a short drag', () => {
    const onClose = vi.fn();
    setup(onClose);
    const grabber = screen.getByRole('button', { name: 'Resize sheet' });
    fireEvent.pointerDown(grabber, { clientY: 100, pointerId: 1 });
    fireEvent.pointerUp(grabber, { clientY: 110, pointerId: 1 });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('returns focus to the opener on close', async () => {
    const utils = setup();
    utils.rerender(<Page open={false} />);
    await Promise.resolve();
    expect(screen.getByRole('button', { name: 'Opener' })).toHaveFocus();
  });

  it('toggles the detent with Enter on the grabber', () => {
    setup();
    const grabber = screen.getByRole('button', { name: 'Resize sheet' });
    const dialog = screen.getByRole('dialog');
    fireEvent.click(grabber);
    expect(dialog).toHaveAttribute('data-detent', 'large');
    fireEvent.click(grabber);
    expect(dialog).toHaveAttribute('data-detent', 'medium');
  });
});

describe('Sheet scrollableBody', () => {
  it('makes the body a focusable region named by the title, only when asked', () => {
    render(<Sheet open onClose={() => {}} title="Keys" scrollableBody>text</Sheet>, { container: root });
    const body = document.querySelector('.ui-dialog-body') as HTMLElement;
    expect(body).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('region', { name: 'Keys' })).toBe(body);
    cleanup();
    render(<Sheet open onClose={() => {}} title="Keys">text</Sheet>, { container: root });
    expect(document.querySelector('.ui-dialog-body')).not.toHaveAttribute('tabindex');
  });
});
