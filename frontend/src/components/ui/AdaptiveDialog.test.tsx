import { describe, it, expect, afterEach, vi } from 'vitest';
import { useRef } from 'react';
import { render, cleanup, screen } from '@testing-library/react';
import AdaptiveDialog from './AdaptiveDialog';
import { stubMatchMedia } from '../../test/matchMedia';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('AdaptiveDialog', () => {
  it('renders a sheet on mobile', () => {
    stubMatchMedia((q) => q.includes('max-width'));
    render(<AdaptiveDialog open onClose={() => {}} title="T">x</AdaptiveDialog>);
    expect(document.querySelector('.ui-sheet')).not.toBeNull();
    expect(document.querySelector('.ui-dialog-panel')).toBeNull();
  });

  it('renders a dialog on desktop', () => {
    stubMatchMedia(() => false);
    render(<AdaptiveDialog open onClose={() => {}} title="T">x</AdaptiveDialog>);
    expect(document.querySelector('.ui-dialog-panel')).not.toBeNull();
    expect(document.querySelector('.ui-sheet')).toBeNull();
  });

  describe('on mobile (Sheet) it keeps the Dialog props', () => {
    function WithFocus() {
      const ref = useRef<HTMLInputElement>(null);
      return (
        <AdaptiveDialog open onClose={() => {}} title="T" initialFocusRef={ref}>
          <button type="button">First</button>
          <input ref={ref} aria-label="Target" />
        </AdaptiveDialog>
      );
    }

    it('focuses initialFocusRef', () => {
      stubMatchMedia((q) => q.includes('max-width'));
      render(<WithFocus />);
      expect(document.querySelector('.ui-sheet')).not.toBeNull();
      expect(screen.getByRole('textbox', { name: 'Target' })).toHaveFocus();
    });

    it('describes the sheet with description', () => {
      stubMatchMedia((q) => q.includes('max-width'));
      render(<AdaptiveDialog open onClose={() => {}} title="T" description="Details here">x</AdaptiveDialog>);
      expect(screen.getByRole('dialog', { name: 'T' })).toHaveAccessibleDescription('Details here');
    });

    it('describes the sheet with describedBy', () => {
      stubMatchMedia((q) => q.includes('max-width'));
      render(<AdaptiveDialog open onClose={() => {}} title="T" describedBy="d1"><p id="d1">From the body</p></AdaptiveDialog>);
      expect(screen.getByRole('dialog', { name: 'T' })).toHaveAccessibleDescription('From the body');
    });

    it('keeps className and icon', () => {
      stubMatchMedia((q) => q.includes('max-width'));
      render(<AdaptiveDialog open onClose={() => {}} title="T" className="ui-dialog--danger" icon={<svg data-testid="icon" />}>x</AdaptiveDialog>);
      const sheet = screen.getByRole('dialog', { name: 'T' });
      expect(sheet).toHaveClass('ui-sheet', 'ui-dialog--danger');
      expect(sheet.querySelector('.ui-dialog-icon [data-testid="icon"]')).not.toBeNull();
    });
  });
});
