import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import TypeMark from './TypeMark';
import { TYPE_MARK_HUES } from '../constants/typeMarks';

describe('TypeMark', () => {
  it('takes the pixel sizes and keeps the old size names', () => {
    const { container } = render(<><TypeMark type="note" size={40} /><TypeMark type="note" size="sm" /></>);
    const marks = container.querySelectorAll('.type-mark');
    expect(marks[0]).toHaveClass('type-mark--40');
    expect(marks[1]).toHaveClass('type-mark--24');
  });

  it('has display-only marks for Today and Snippets', () => {
    const { container } = render(<><TypeMark type="daily" /><TypeMark type="snippet" /></>);
    expect(screen.getByRole('img', { name: 'Daily note' }).querySelector('svg')).not.toBeNull();
    expect(screen.getByRole('img', { name: 'Snippet' })).toHaveTextContent('</>');
    expect(container.querySelectorAll('.type-mark')).toHaveLength(2);
  });

  it('keeps the 21 object types', () => {
    expect(Object.keys(TYPE_MARK_HUES)).toHaveLength(21);
  });
});
