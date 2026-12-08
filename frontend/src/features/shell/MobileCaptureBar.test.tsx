import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

const h = vi.hoisted(() => ({ openCapture: vi.fn() }));
vi.mock('../capture/CaptureContext', () => ({ useCapture: () => ({ openCapture: h.openCapture }) }));

import MobileCaptureBar from './MobileCaptureBar';

afterEach(cleanup);

describe('MobileCaptureBar', () => {
  it('a tap on "Capture a thought…" opens capture', () => {
    render(<MobileCaptureBar />);
    fireEvent.click(screen.getByRole('button', { name: 'Capture a thought…' }));
    expect(h.openCapture).toHaveBeenCalledTimes(1);
  });

  it('has no mic or camera buttons', () => {
    render(<MobileCaptureBar />);
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });
});
