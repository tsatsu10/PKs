import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import InPlaceFields from './InPlaceFields';
import { TEST_OBJECT } from './testUtils';

describe('InPlaceFields: a long title', () => {
  it('a 200-character title keeps its full text in `title`, also as it is retyped', () => {
    const long = 'Phase 1 search ranking design '.repeat(7).slice(0, 200);
    expect(long).toHaveLength(200);
    const onChange = vi.fn();
    render(<InPlaceFields object={TEST_OBJECT} initial={{ ...TEST_OBJECT, title: long }} editable onChange={onChange} autoFocusTitle={false} />);
    const input = screen.getByRole('textbox', { name: 'Title' });
    expect(input).toHaveValue(long);
    expect(input).toHaveAttribute('title', long);
    const retyped = `${long.slice(0, 199)}!`;
    fireEvent.change(input, { target: { value: retyped } });
    expect(input).toHaveAttribute('title', retyped);
    expect(onChange).toHaveBeenLastCalledWith({ title: retyped });
  });
});

describe('InPlaceFields: an empty title', () => {
  it('still gives the page heading a name ("Untitled"); typing a title names it', () => {
    render(<InPlaceFields object={TEST_OBJECT} initial={{ ...TEST_OBJECT, title: '' }} editable onChange={vi.fn()} autoFocusTitle={false} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Untitled' })).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), { target: { value: 'Plans' } });
    expect(screen.getByRole('heading', { level: 1, name: 'Plans' })).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), { target: { value: '  ' } });
    expect(screen.getByRole('heading', { level: 1, name: 'Untitled' })).toBeInTheDocument();
  });
});
