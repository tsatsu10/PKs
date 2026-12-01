import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import Skeleton from './Skeleton';

describe('Skeleton kinds', () => {
  it.each([['row', 3], ['card', 3], ['text', 3]])('%s draws its hidden shape', (kind, blocks) => {
    const { container } = render(<Skeleton kind={kind} />);
    expect(container.firstChild).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelectorAll('.skeleton')).toHaveLength(blocks);
  });

  it('still takes a plain className', () => {
    const { container } = render(<Skeleton className="skeleton-line" />);
    expect(container.firstChild).toHaveClass('skeleton', 'skeleton-line');
  });
});
