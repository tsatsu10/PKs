import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Banner from './Banner';

describe('Banner', () => {
  it('is a status, or an alert for warnings, with action and dismiss', () => {
    const onDismiss = vi.fn();
    const { rerender } = render(<Banner tone="info" action={<button type="button">Go</button>} onDismiss={onDismiss}>Hello</Banner>);
    expect(screen.getByRole('status')).toHaveClass('ui-banner');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onDismiss).toHaveBeenCalled();
    rerender(<Banner tone="warning">Careful</Banner>);
    expect(screen.getByRole('alert')).toHaveTextContent('Careful');
  });
});
