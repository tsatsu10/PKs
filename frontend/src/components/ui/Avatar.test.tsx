import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import Avatar from './Avatar';

const bg = (el: Element | null) => (el as HTMLElement).style.background;

describe('Avatar', () => {
  it('uses initials from the name, else the email, and is decorative without a label', () => {
    const { container, rerender } = render(<Avatar name="Ada Lovelace" />);
    expect(container.firstChild).toHaveTextContent('AL');
    expect(container.firstChild).toHaveAttribute('aria-hidden', 'true');
    rerender(<Avatar email="grace.hopper@example.com" label="Grace" />);
    expect(screen.getByRole('img', { name: 'Grace' })).toHaveTextContent('GH');
  });

  it('colours the same person the same way, and different people can differ', () => {
    const { container: a1 } = render(<Avatar name="Ada" />);
    const { container: a2 } = render(<Avatar name="Ada" />);
    const { container: g } = render(<Avatar name="Grace" />);
    expect(bg(a1.firstElementChild)).toContain('color-mix');
    expect(bg(a1.firstElementChild)).toBe(bg(a2.firstElementChild));
    expect(bg(g.firstElementChild)).not.toBe(bg(a1.firstElementChild));
  });
});
