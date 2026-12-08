import { useEffect, useState } from 'react';

/** An on-screen keyboard shrinks the visual viewport; a browser toolbar sliding away doesn't by this much. */
const KEYBOARD_MIN_PX = 150;

function keyboardOpen(): boolean {
  const viewport = typeof window === 'undefined' ? null : window.visualViewport;
  return !!viewport && viewport.height < window.innerHeight - KEYBOARD_MIN_PX;
}

/** True while an on-screen keyboard is up, so fixed bottom bars can get out of its way. */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(keyboardOpen);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => setOpen(keyboardOpen());
    viewport.addEventListener('resize', update);
    return () => viewport.removeEventListener('resize', update);
  }, []);
  return open;
}
