import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup } from '@testing-library/react';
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
});
