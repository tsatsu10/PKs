import { Plus } from 'lucide-react';
import { useCapture } from '../capture/CaptureContext';

/**
 * The capture bar at ≤ 768 px (mobile-inventory §1.4): a 344 × 50 pill 12 px above the tab bar.
 * A tap anywhere opens quick capture. The design's mic and camera are left out (no voice or
 * photo capture exists).
 */
export default function MobileCaptureBar() {
  const { openCapture } = useCapture();
  return (
    <button type="button" className="mobile-capture" onClick={openCapture}>
      <span className="mobile-capture-plus" aria-hidden="true">
        <Plus size={20} />
      </span>
      Capture a thought…
    </button>
  );
}
