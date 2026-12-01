import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import LoadingScreen from './LoadingScreen';

describe('LoadingScreen', () => {
  it('is a polite "Loading" status drawn as skeleton text', () => {
    const { container } = render(<LoadingScreen />);
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    expect(container.querySelectorAll('.skeleton')).toHaveLength(3);
    expect(container.querySelector('img')).toBeNull();
  });
});
