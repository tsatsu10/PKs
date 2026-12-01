import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Chip from './Chip';

describe('Chip', () => {
  it('names the remove button after the chip', () => {
    const onRemove = vi.fn();
    render(<Chip onRemove={onRemove}>Research</Chip>);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Research' }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it('uses the remove label given', () => {
    render(<Chip onRemove={() => {}} removeLabel="Remove tag Research">Research</Chip>);
    expect(screen.getByRole('button', { name: 'Remove tag Research' })).toBeInTheDocument();
  });

  it('has no button without onRemove', () => {
    render(<Chip>Research</Chip>);
    expect(screen.getByText('Research')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('is a toggle button with onClick', () => {
    const onClick = vi.fn();
    const { rerender } = render(<Chip onClick={onClick} pressed={false}>Engineering</Chip>);
    const chip = screen.getByRole('button', { name: 'Engineering' });
    expect(chip).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(chip);
    expect(onClick).toHaveBeenCalledTimes(1);
    rerender(<Chip onClick={onClick} pressed tone="selected">Engineering</Chip>);
    expect(screen.getByRole('button', { name: 'Engineering' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('keeps remove working on a clickable chip', () => {
    const onRemove = vi.fn();
    render(<Chip onClick={() => {}} pressed onRemove={onRemove}>Engineering</Chip>);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Engineering' }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it('links when given href', () => {
    render(<MemoryRouter><Chip href="/?tag=1">Research</Chip></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Research' })).toHaveAttribute('href', '/?tag=1');
  });
});
