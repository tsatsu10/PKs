import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import FilterBar from './FilterBar';

describe('FilterBar', () => {
  it('names the remove button and calls onRemove', () => {
    const onRemove = vi.fn();
    render(<FilterBar label="Filters" chips={[{ id: 't', label: 'Type: Note', onRemove }]} />);
    expect(screen.getByRole('group', { name: 'Filters' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove filter Type: Note' }));
    expect(onRemove).toHaveBeenCalled();
  });

  it('opens a chip and clears all', () => {
    const onOpen = vi.fn();
    const onClearAll = vi.fn();
    render(<FilterBar label="Filters" chips={[{ id: 't', label: 'Type: Note', onOpen }]} onClearAll={onClearAll} />);
    fireEvent.click(screen.getByRole('button', { name: 'Type: Note' }));
    expect(onOpen).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(onClearAll).toHaveBeenCalled();
  });
});
