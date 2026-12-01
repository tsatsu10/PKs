import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import SegmentedControl from './SegmentedControl';

describe('SegmentedControl', () => {
  it('ArrowRight selects the next option', () => {
    const onChange = vi.fn();
    render(
      <SegmentedControl
        label="View"
        value="list"
        onChange={onChange}
        options={[{ value: 'list', label: 'List', count: 3 }, { value: 'grid', label: 'Grid' }]}
      />,
    );
    const list = screen.getByRole('radio', { name: /List/ });
    expect(list).toHaveAttribute('aria-checked', 'true');
    fireEvent.keyDown(list, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenCalledWith('grid');
    expect(screen.getByRole('radio', { name: 'Grid' })).toHaveFocus();
  });
});
